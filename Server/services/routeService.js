const axios = require("axios");
require("dotenv").config();

const threshold = 300; // seconds (5 minutes)
const mp = new Map();
const weightFactor = 0.5;

/* =======================
   OSRM TIME + DISTANCE
======================= */
async function getTimeAndDistance(src, dest) {
    try {
        const url = `http://router.project-osrm.org/route/v1/driving/${src.lng},${src.lat};${dest.lng},${dest.lat}?overview=false`;
        const response = await axios.get(url, { timeout: 10000 });

        if (response.data.code !== "Ok" || !response.data.routes || response.data.routes.length === 0) {
            throw new Error("No route found");
        }

        const time = Math.round(response.data.routes[0].duration);
        const distance = Math.round(response.data.routes[0].distance); // meters

        return { time, distance };
    } catch (err) {
        console.error("OSRM Error:", err.message);
        throw new Error("Route calculation failed");
    }
}

/* =======================
   PRECOMPUTE ALL TIMES & DISTANCES
======================= */
async function calculateTimes(source, stops) {
    const all = [source, ...stops];

    for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
            const x = all[i];
            const y = all[j];

            const { time, distance } = await getTimeAndDistance(x, y);

            mp.set(`${x.name}|${y.name}`, { time, distance });
            mp.set(`${y.name}|${x.name}`, { time, distance });
        }
    }
}

/* =======================
   CATEGORY WEIGHT MAPPING
======================= */
function getCategoryWeight(category, categoryClass) {
    const weights = {
        'hospital': 100, 'clinic': 100, 'doctors': 95,
        'pharmacy': 90,
        'school': 70, 'university': 70, 'college': 70,
        'office': 80, 'commercial': 75,
        'restaurant': 40, 'cafe': 40, 'fast_food': 40,
        'park': 20, 'garden': 20, 'playground': 25,
        'bus_station': 60, 'train_station': 65, 'airport': 85,
        'bank': 65, 'atm': 50,
        'supermarket': 55, 'marketplace': 55,
        'place_of_worship': 45,
        'police': 90, 'fire_station': 95,
    };

    if (weights[category]) return weights[category];

    // Class-level defaults
    if (categoryClass === 'amenity') return 60;
    if (categoryClass === 'building') return 50;
    if (categoryClass === 'shop') return 45;

    return 50; // default
}

/* =======================
   URGENCY SCORE
======================= */
function calculateUrgencyScore(stop, currentTime, travelTimeSeconds) {
    if (stop.deadline) {
        const deadlineTime = new Date(stop.deadline).getTime();
        const arrivalTime = currentTime + (travelTimeSeconds * 1000);
        const remainingMs = deadlineTime - arrivalTime;
        return {
            score: remainingMs / 60000,
            hasDeadline: true,
            remainingMinutes: remainingMs / 60000
        };
    }

    // No deadline: use category weight (invert so lower = more important)
    const weight = getCategoryWeight(stop.category, stop.categoryClass);
    return {
        score: 1000 - weight,
        hasDeadline: false,
        categoryWeight: weight
    };
}

/* =======================
   EXPLANATION GENERATION
======================= */
function generateExplanation(stop, position, context) {
    if (stop.deadline) {
        const mins = Math.round(context.remainingMinutes);
        if (mins < 60) return `Deadline in ${mins} minutes — must visit now`;
        return `Deadline in ${Math.round(mins / 60 * 10) / 10} hours — prioritized by urgency`;
    }

    const catName = stop.category || 'location';
    if (context.categoryWeight >= 90) return `${catName} — critical category, prioritized`;
    if (context.categoryWeight >= 70) return `${catName} — important category`;
    if (context.isNearby) return `On the way — only ${Math.round(context.detourMinutes)} min detour`;
    return `Flexible stop — no time constraints`;
}

/* =======================
   FIND NEARBY FLEXIBLE STOPS
======================= */
function findNearbyFlexibleStops(srcName, destName, flexibleStops) {
    const baseEntry = mp.get(`${srcName}|${destName}`);
    if (!baseEntry) return [];

    const baseTime = baseEntry.time;
    const nearby = [];

    for (let i = 0; i < flexibleStops.length; i++) {
        const stopEntry1 = mp.get(`${srcName}|${flexibleStops[i].name}`);
        const stopEntry2 = mp.get(`${flexibleStops[i].name}|${destName}`);

        if (!stopEntry1 || !stopEntry2) continue;

        const detour = stopEntry1.time + stopEntry2.time - baseTime;

        if (detour <= threshold) {
            nearby.push({
                index: i,
                detourSeconds: detour,
                detourMinutes: detour / 60
            });
        }
    }

    // Sort by distance from source (closest first)
    nearby.sort((a, b) => {
        const aTime = mp.get(`${srcName}|${flexibleStops[a.index].name}`).time;
        const bTime = mp.get(`${srcName}|${flexibleStops[b.index].name}`).time;
        return aTime - bTime;
    });

    return nearby;
}

/* =======================
   MAIN ROUTE BUILDING
======================= */
async function buildRoute(source, stops, currentTime, costFn) {
    mp.clear();
    await calculateTimes(source, stops);

    if (!currentTime) {
        currentTime = Date.now();
    }

    // Default cost function: time-based (fastest)
    if (!costFn) {
        costFn = function (timeSeconds) {
            return timeSeconds;
        };
    }

    // Separate stops into deadline and flexible
    let deadlineStops = [];
    let flexibleStops = [];

    for (const s of stops) {
        if (s.deadline) {
            deadlineStops.push({ ...s });
        } else {
            flexibleStops.push({ ...s });
        }
    }

    // Sort deadline stops by urgency (tightest deadline first)
    deadlineStops.sort((a, b) => {
        const aTime = new Date(a.deadline).getTime();
        const bTime = new Date(b.deadline).getTime();
        return aTime - bTime;
    });

    const orderedStops = [];
    let currSrcName = source.name;
    let currSrcNode = source;
    let simulatedTime = currentTime;
    let totalTime = 0;
    let totalDistance = 0;

    /* ===== PHASE 1: DEADLINE STOPS ===== */
    while (deadlineStops.length > 0) {
        const dest = deadlineStops[0];

        const entry = mp.get(`${currSrcName}|${dest.name}`);
        if (!entry) {
            // Cannot compute route to this stop, skip it
            deadlineStops.splice(0, 1);
            continue;
        }

        const travelTime = entry.time;
        const travelDist = entry.distance;

        // Calculate urgency for this deadline stop
        const urgency = calculateUrgencyScore(dest, simulatedTime, travelTime);

        // Check for nearby flexible stops (detour <= threshold) before going to deadline stop
        const nearbyResults = findNearbyFlexibleStops(currSrcName, dest.name, flexibleStops);

        // Insert nearby flexible stops first (remove from back to front to preserve indices)
        const indicesToRemove = [];
        for (const nearby of nearbyResults) {
            const flexStop = flexibleStops[nearby.index];
            const flexEntry = mp.get(`${currSrcName}|${flexStop.name}`);
            if (!flexEntry) continue;

            const flexWeight = getCategoryWeight(flexStop.category, flexStop.categoryClass);
            const flexExplanation = generateExplanation(flexStop, orderedStops.length + 1, {
                categoryWeight: flexWeight,
                isNearby: true,
                detourMinutes: nearby.detourMinutes
            });

            orderedStops.push({
                name: flexStop.name,
                lat: flexStop.lat,
                lng: flexStop.lng,
                category: flexStop.category,
                deadline: flexStop.deadline || null,
                explanation: flexExplanation
            });

            totalTime += flexEntry.time;
            totalDistance += flexEntry.distance;
            simulatedTime += flexEntry.time * 1000;
            currSrcName = flexStop.name;
            currSrcNode = flexStop;
            indicesToRemove.push(nearby.index);
        }

        // Remove inserted flexible stops (descending order to preserve indices)
        indicesToRemove.sort((a, b) => b - a);
        for (const idx of indicesToRemove) {
            flexibleStops.splice(idx, 1);
        }

        // Now add the deadline stop
        const finalEntry = mp.get(`${currSrcName}|${dest.name}`);
        const finalTravelTime = finalEntry ? finalEntry.time : travelTime;
        const finalTravelDist = finalEntry ? finalEntry.distance : travelDist;
        const finalUrgency = calculateUrgencyScore(dest, simulatedTime, finalTravelTime);

        const explanation = generateExplanation(dest, orderedStops.length + 1, {
            remainingMinutes: finalUrgency.remainingMinutes
        });

        orderedStops.push({
            name: dest.name,
            lat: dest.lat,
            lng: dest.lng,
            category: dest.category,
            deadline: dest.deadline,
            explanation: explanation
        });

        totalTime += finalTravelTime;
        totalDistance += finalTravelDist;
        simulatedTime += finalTravelTime * 1000;
        currSrcName = dest.name;
        currSrcNode = dest;
        deadlineStops.splice(0, 1);
    }

    /* ===== PHASE 2: REMAINING FLEXIBLE STOPS ===== */
    while (flexibleStops.length > 0) {
        let bestIndex = -1;
        let bestCost = Infinity;

        for (let i = 0; i < flexibleStops.length; i++) {
            const entry = mp.get(`${currSrcName}|${flexibleStops[i].name}`);
            if (!entry) continue;

            const catWeight = getCategoryWeight(flexibleStops[i].category, flexibleStops[i].categoryClass);
            const cost = costFn(entry.time, entry.distance, currSrcNode, flexibleStops[i]) + (1000 - catWeight) * weightFactor;

            if (cost < bestCost) {
                bestCost = cost;
                bestIndex = i;
            }
        }

        if (bestIndex === -1) break;

        const chosen = flexibleStops[bestIndex];
        const entry = mp.get(`${currSrcName}|${chosen.name}`);
        const catWeight = getCategoryWeight(chosen.category, chosen.categoryClass);

        const explanation = generateExplanation(chosen, orderedStops.length + 1, {
            categoryWeight: catWeight,
            isNearby: false,
            detourMinutes: 0
        });

        orderedStops.push({
            name: chosen.name,
            lat: chosen.lat,
            lng: chosen.lng,
            category: chosen.category,
            deadline: chosen.deadline || null,
            explanation: explanation
        });

        totalTime += entry.time;
        totalDistance += entry.distance;
        simulatedTime += entry.time * 1000;
        currSrcName = chosen.name;
        currSrcNode = chosen;
        flexibleStops.splice(bestIndex, 1);
    }

    return {
        orderedStops,
        totalTime,                        // seconds
        totalDistance: totalDistance / 1000 // convert meters to km
    };
}

module.exports = { buildRoute, getCategoryWeight, calculateUrgencyScore };
