/* =======================
   K-MEANS CLUSTERING SERVICE
   For multi-driver route splitting
======================= */

/**
 * Haversine distance between two lat/lng points (returns km)
 */
function haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth's radius in km
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

function toRad(deg) {
    return deg * (Math.PI / 180);
}

/**
 * Compute the centroid (mean lat/lng) of a set of stops
 */
function computeCentroid(stops) {
    if (stops.length === 0) return { lat: 0, lng: 0 };

    let sumLat = 0;
    let sumLng = 0;
    for (const stop of stops) {
        sumLat += stop.lat;
        sumLng += stop.lng;
    }
    return {
        lat: sumLat / stops.length,
        lng: sumLng / stops.length
    };
}

/**
 * K-Means clustering
 * @param {Array} stops - Array of stop objects with lat, lng
 * @param {Number} k - Number of clusters (drivers)
 * @param {Array} driverLocations - Array of { lat, lng } for initial centroids
 * @returns {Array} Array of k arrays (clusters of stops)
 */
function kMeansClustering(stops, k, driverLocations) {
    // Edge case: if k > stops.length, reduce k
    if (k > stops.length) {
        k = stops.length;
    }

    // Edge case: no stops
    if (stops.length === 0) {
        const result = [];
        for (let i = 0; i < k; i++) {
            result.push([]);
        }
        return result;
    }

    // Initialize centroids from driver locations
    let centroids = [];
    for (let i = 0; i < k; i++) {
        if (driverLocations && driverLocations[i]) {
            centroids.push({
                lat: driverLocations[i].lat,
                lng: driverLocations[i].lng
            });
        } else {
            // Fallback: use a random stop as centroid
            const randIdx = Math.floor(Math.random() * stops.length);
            centroids.push({
                lat: stops[randIdx].lat,
                lng: stops[randIdx].lng
            });
        }
    }

    const maxIterations = 20;
    let clusters = [];

    for (let iter = 0; iter < maxIterations; iter++) {
        // Initialize empty clusters
        clusters = [];
        for (let i = 0; i < k; i++) {
            clusters.push([]);
        }

        // Assign each stop to nearest centroid
        for (const stop of stops) {
            let bestCluster = 0;
            let bestDist = Infinity;

            for (let c = 0; c < k; c++) {
                const dist = haversineDistance(
                    stop.lat, stop.lng,
                    centroids[c].lat, centroids[c].lng
                );
                if (dist < bestDist) {
                    bestDist = dist;
                    bestCluster = c;
                }
            }

            clusters[bestCluster].push(stop);
        }

        // Handle empty clusters: reassign farthest stop from largest cluster
        for (let c = 0; c < k; c++) {
            if (clusters[c].length === 0) {
                // Find the largest cluster
                let largestIdx = 0;
                let largestSize = 0;
                for (let j = 0; j < k; j++) {
                    if (clusters[j].length > largestSize) {
                        largestSize = clusters[j].length;
                        largestIdx = j;
                    }
                }

                // Only reassign if the largest cluster has more than 1 stop
                if (clusters[largestIdx].length > 1) {
                    // Find the farthest stop from the largest cluster's centroid
                    const largeCentroid = centroids[largestIdx];
                    let farthestIdx = 0;
                    let farthestDist = 0;

                    for (let s = 0; s < clusters[largestIdx].length; s++) {
                        const dist = haversineDistance(
                            clusters[largestIdx][s].lat, clusters[largestIdx][s].lng,
                            largeCentroid.lat, largeCentroid.lng
                        );
                        if (dist > farthestDist) {
                            farthestDist = dist;
                            farthestIdx = s;
                        }
                    }

                    // Move the farthest stop to the empty cluster
                    const movedStop = clusters[largestIdx].splice(farthestIdx, 1)[0];
                    clusters[c].push(movedStop);
                }
            }
        }

        // Recalculate centroids
        let converged = true;
        for (let c = 0; c < k; c++) {
            if (clusters[c].length === 0) continue;

            const newCentroid = computeCentroid(clusters[c]);
            const shift = haversineDistance(
                centroids[c].lat, centroids[c].lng,
                newCentroid.lat, newCentroid.lng
            );

            // Consider converged if all centroids moved less than 0.01 km
            if (shift > 0.01) {
                converged = false;
            }
            centroids[c] = newCentroid;
        }

        if (converged) break;
    }

    return clusters;
}

/**
 * Assign clusters to nearest drivers
 * @param {Array} clusters - Array of arrays of stops
 * @param {Array} drivers - Array of { name, startLat, startLng }
 * @returns {Array} Array of { driverIndex, driverName, startLocation, stops }
 */
function assignClustersToDrivers(clusters, drivers) {
    const assignments = [];
    const usedDrivers = new Set();

    // For each cluster, compute centroid and find the nearest available driver
    const clusterCentroids = clusters.map(cluster => computeCentroid(cluster));

    // Build a distance matrix: cluster x driver
    const distMatrix = [];
    for (let c = 0; c < clusters.length; c++) {
        distMatrix[c] = [];
        for (let d = 0; d < drivers.length; d++) {
            distMatrix[c][d] = haversineDistance(
                clusterCentroids[c].lat, clusterCentroids[c].lng,
                drivers[d].startLat, drivers[d].startLng
            );
        }
    }

    // Greedy assignment: for each cluster, pick the nearest unused driver
    // Build pairs and sort by distance
    const pairs = [];
    for (let c = 0; c < clusters.length; c++) {
        for (let d = 0; d < drivers.length; d++) {
            pairs.push({ cluster: c, driver: d, dist: distMatrix[c][d] });
        }
    }
    pairs.sort((a, b) => a.dist - b.dist);

    const assignedClusters = new Set();

    for (const pair of pairs) {
        if (assignedClusters.has(pair.cluster) || usedDrivers.has(pair.driver)) continue;

        assignments.push({
            driverIndex: pair.driver,
            driverName: drivers[pair.driver].name || `Driver ${pair.driver + 1}`,
            startLocation: {
                name: drivers[pair.driver].name || `Driver ${pair.driver + 1} Start`,
                lat: drivers[pair.driver].startLat,
                lng: drivers[pair.driver].startLng
            },
            stops: clusters[pair.cluster]
        });

        assignedClusters.add(pair.cluster);
        usedDrivers.add(pair.driver);

        if (assignedClusters.size === clusters.length) break;
    }

    // Handle case where there are more clusters than drivers (shouldn't happen normally)
    for (let c = 0; c < clusters.length; c++) {
        if (!assignedClusters.has(c)) {
            // Assign to driver 0 as fallback
            assignments.push({
                driverIndex: 0,
                driverName: drivers[0].name || 'Driver 1',
                startLocation: {
                    name: drivers[0].name || 'Driver 1 Start',
                    lat: drivers[0].startLat,
                    lng: drivers[0].startLng
                },
                stops: clusters[c]
            });
        }
    }

    // Sort by driver index
    assignments.sort((a, b) => a.driverIndex - b.driverIndex);

    return assignments;
}

module.exports = { kMeansClustering, assignClustersToDrivers, haversineDistance };
