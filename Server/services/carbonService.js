const axios = require('axios');

const EMISSION_FACTORS = {
    petrol_car: 120,   // grams CO₂ per km
    diesel_car: 105,
    ev: 20,
    electric_vehicle: 20,
    motorcycle: 70,
    van: 180,
    delivery_van: 180
};

/**
 * Get elevation data for a list of coordinates
 * @param {Array} coordinates - Array of { lat, lng }
 * @returns {Array|null} Array of elevations in meters, or null if API fails
 */
async function getElevation(coordinates) {
    if (!coordinates || coordinates.length === 0) return null;

    try {
        const locations = coordinates.map(c => ({
            latitude: c.lat,
            longitude: c.lng
        }));

        const response = await axios.post(
            'https://api.open-elevation.com/api/v1/lookup',
            { locations },
            { timeout: 5000 }
        );

        if (response.data && response.data.results) {
            return response.data.results.map(r => r.elevation);
        }

        return null;
    } catch (err) {
        console.warn("Open-Elevation API failed, skipping elevation adjustment:", err.message);
        return null;
    }
}

/**
 * Calculate CO₂ footprint for a route
 * @param {Array} orderedStops - Array of ordered stop objects with name, lat, lng
 * @param {Object} source - Source location { name, lat, lng }
 * @param {String} vehicleType - Vehicle type key
 * @param {Map} distanceMap - Precomputed distance map (name|name -> { time, distance })
 * @returns {Object} { co2Grams, totalDistanceKm, elevationGain, breakdown }
 */

async function calculateCarbonFootprint(orderedStops, source, vehicleType, distanceMap) {
    const emissionFactor = EMISSION_FACTORS[vehicleType] || EMISSION_FACTORS.petrol_car;
    const waypoints = [source, ...orderedStops];
    const breakdown = [];
    let totalDistanceMeters = 0;

    // 1. Calculate total distance from precomputed distance map (segment by segment)
    for (let i = 0; i < waypoints.length - 1; i++) {
        const fromName = waypoints[i].name;
        const toName = waypoints[i + 1].name;
        const key = `${fromName}|${toName}`;

        let segmentDistance = 0;
        if (distanceMap && distanceMap.has(key)) {
            segmentDistance = distanceMap.get(key).distance; // meters
        }

        totalDistanceMeters += segmentDistance;
        breakdown.push({
            from: fromName,
            to: toName,
            distanceKm: segmentDistance / 1000,
            co2Grams: (segmentDistance / 1000) * emissionFactor
        });
    }

    const totalDistanceKm = totalDistanceMeters / 1000;

    // 2. Get elevation data for all waypoints
    const coordinates = waypoints.map(w => ({ lat: w.lat, lng: w.lng }));
    const elevations = await getElevation(coordinates);

    // 3. Calculate elevation gain (sum of positive elevation changes)
    let elevationGain = 0;
    if (elevations) {
        for (let i = 1; i < elevations.length; i++) {
            const diff = elevations[i] - elevations[i - 1];
            if (diff > 0) {
                elevationGain += diff;
            }
        }

        // Update breakdown with elevation info
        for (let i = 0; i < breakdown.length; i++) {
            if (i < elevations.length - 1) {
                const eleDiff = elevations[i + 1] - elevations[i];
                const elevationPenalty = eleDiff > 0 ? eleDiff * 0.5 : 0;
                breakdown[i].elevationChange = eleDiff;
                breakdown[i].elevationPenaltyGrams = elevationPenalty;
                breakdown[i].co2Grams += elevationPenalty;
            }
        }
    }

    // 4. Calculate total CO₂
    const baseCO2 = totalDistanceKm * emissionFactor;
    const elevationPenalty = elevationGain * 0.5; // grams per meter climbed
    const totalCO2 = baseCO2 + elevationPenalty;

    return {
        co2Grams: Math.round(totalCO2),
        totalDistanceKm: Math.round(totalDistanceKm * 100) / 100,
        elevationGain: Math.round(elevationGain),
        breakdown
    };
}

/**
 * Calculate green cost for route optimization (used for greenest route)
 * Blends time and CO₂ with heavier weight on emissions
 * @param {Number} timeSeconds - Travel time in seconds
 * @param {Number} co2Grams - CO₂ emissions in grams
 * @returns {Number} Blended green cost
 */
function greenCost(timeSeconds, co2Grams) {
    return (timeSeconds * 0.3) + (co2Grams * 0.7);
}

module.exports = { calculateCarbonFootprint, greenCost, EMISSION_FACTORS, getElevation };
