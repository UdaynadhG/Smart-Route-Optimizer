const exp = require('express');
const router = exp.Router();
const expressasynchandler = require('express-async-handler');
const Route = require('../models/routeModel');
const { buildRoute } = require('../services/routeService');
const { kMeansClustering, assignClustersToDrivers } = require('../services/clusterService');
const { calculateCarbonFootprint, greenCost, EMISSION_FACTORS, getElevation } = require('../services/carbonService');

/* =======================
   POST /optimize 
   Optimizes routes for single or multi-driver scenarios
======================= */
router.post('/optimize', expressasynchandler(async (req, res) => {
    const { source, stops, mode, driverCount, drivers, vehicleType, optimizeFor } = req.body;

    // Validation
    if (!source || !source.lat || !source.lng || !source.name) {
        res.status(400);
        throw new Error("Source with name, lat, and lng is required");
    }

    if (!stops || !Array.isArray(stops) || stops.length === 0) {
        res.status(400);
        throw new Error("At least one stop is required");
    }

    for (const stop of stops) {
        if (!stop.name || stop.lat === undefined || stop.lng === undefined) {
            res.status(400);
            throw new Error("Each stop must have name, lat, and lng");
        }
    }

    const currentTime = Date.now();
    const vType = vehicleType || 'petrol_car';
    const optimize = optimizeFor || 'compare';

    // === FETCH ELEVATIONS FOR GREEN ROUTING ===
    const allCoords = [{ lat: source.lat, lng: source.lng }, ...stops.map(s => ({ lat: s.lat, lng: s.lng }))];
    if (mode === 'multi') {
        drivers.forEach(d => allCoords.push({ lat: d.startLat, lng: d.startLng }));
    }
    
    const elevationsArr = await getElevation(allCoords);
    const elevationsMap = new Map();
    if (elevationsArr) {
        allCoords.forEach((c, idx) => {
            elevationsMap.set(`${c.lat},${c.lng}`, elevationsArr[idx]);
        });
    }

    let fastestResult = null;
    let greenestResult = null;

    if (mode === 'multi') {
        /* ===== MULTI-DRIVER MODE ===== */
        const numDrivers = driverCount || 2;

        if (!drivers || drivers.length < numDrivers) {
            res.status(400);
            throw new Error(`${numDrivers} driver locations are required for multi-driver mode`);
        }

        const driverLocations = drivers.map(d => ({
            lat: d.startLat,
            lng: d.startLng
        }));

        const clusters = kMeansClustering(stops, numDrivers, driverLocations);
        const driverAssignments = assignClustersToDrivers(clusters, drivers);

        // === FASTEST ROUTES ===
        if (optimize === 'fastest' || optimize === 'compare') {
            const fastestRoutes = [];

            for (const assignment of driverAssignments) {
                if (assignment.stops.length === 0) {
                    fastestRoutes.push({
                        driverIndex: assignment.driverIndex,
                        driverName: assignment.driverName,
                        startLocation: assignment.startLocation,
                        orderedStops: [],
                        totalTime: 0,
                        totalDistance: 0,
                        co2: 0
                    });
                    continue;
                }

                const driverSource = assignment.startLocation;
                const result = await buildRoute(driverSource, assignment.stops, currentTime);

                const carbon = await calculateCarbonFootprint(
                    result.orderedStops, driverSource, vType, null
                );

                fastestRoutes.push({
                    driverIndex: assignment.driverIndex,
                    driverName: assignment.driverName,
                    startLocation: assignment.startLocation,
                    orderedStops: result.orderedStops,
                    totalTime: result.totalTime,
                    totalDistance: result.totalDistance,
                    co2: carbon.co2Grams
                });
            }

            fastestResult = { routes: fastestRoutes };
        }

        // === GREENEST ROUTES ===
        if (optimize === 'greenest' || optimize === 'compare') {
            const greenestRoutes = [];
            const emissionFactor = EMISSION_FACTORS[vType] || EMISSION_FACTORS.petrol_car;

            for (const assignment of driverAssignments) {
                if (assignment.stops.length === 0) {
                    greenestRoutes.push({
                        driverIndex: assignment.driverIndex,
                        driverName: assignment.driverName,
                        startLocation: assignment.startLocation,
                        orderedStops: [],
                        totalTime: 0,
                        totalDistance: 0,
                        co2: 0
                    });
                    continue;
                }

                const driverSource = assignment.startLocation;

                // Green cost function: blend time and estimated CO₂
                const greenCostFn = function (timeSeconds, distanceMeters, fromNode, toNode) {
                    const distKm = distanceMeters / 1000;
                    let estimatedCO2 = distKm * emissionFactor;

                    if (fromNode && toNode) {
                        const fromEle = elevationsMap.get(`${fromNode.lat},${fromNode.lng}`);
                        const toEle = elevationsMap.get(`${toNode.lat},${toNode.lng}`);
                        if (fromEle !== undefined && toEle !== undefined && toEle > fromEle) {
                            estimatedCO2 += (toEle - fromEle) * 0.5; // add elevation penalty to CO2 estimate
                        }
                    }

                    return greenCost(timeSeconds, estimatedCO2);
                };

                const result = await buildRoute(driverSource, assignment.stops, currentTime, greenCostFn);

                const carbon = await calculateCarbonFootprint(
                    result.orderedStops, driverSource, vType, null
                );

                greenestRoutes.push({
                    driverIndex: assignment.driverIndex,
                    driverName: assignment.driverName,
                    startLocation: assignment.startLocation,
                    orderedStops: result.orderedStops,
                    totalTime: result.totalTime,
                    totalDistance: result.totalDistance,
                    co2: carbon.co2Grams
                });
            }

            greenestResult = { routes: greenestRoutes };
        }
    } else {
        /* ===== SINGLE-DRIVER MODE ===== */

        // === FASTEST ROUTE ===
        if (optimize === 'fastest' || optimize === 'compare') {
            const result = await buildRoute(source, stops, currentTime);

            const carbon = await calculateCarbonFootprint(
                result.orderedStops, source, vType, null
            );

            fastestResult = {
                routes: [{
                    driverIndex: 0,
                    driverName: 'Driver 1',
                    startLocation: { name: source.name, lat: source.lat, lng: source.lng },
                    orderedStops: result.orderedStops,
                    totalTime: result.totalTime,
                    totalDistance: result.totalDistance,
                    co2: carbon.co2Grams
                }]
            };
        }

        // === GREENEST ROUTE ===
        if (optimize === 'greenest' || optimize === 'compare') {
            const emissionFactor = EMISSION_FACTORS[vType] || EMISSION_FACTORS.petrol_car;

            const greenCostFn = function (timeSeconds, distanceMeters, fromNode, toNode) {
                const distKm = distanceMeters / 1000;
                let estimatedCO2 = distKm * emissionFactor;

                if (fromNode && toNode) {
                    const fromEle = elevationsMap.get(`${fromNode.lat},${fromNode.lng}`);
                    const toEle = elevationsMap.get(`${toNode.lat},${toNode.lng}`);
                    if (fromEle !== undefined && toEle !== undefined && toEle > fromEle) {
                        estimatedCO2 += (toEle - fromEle) * 0.5; // add elevation penalty to CO2 estimate
                    }
                }

                return greenCost(timeSeconds, estimatedCO2);
            };

            const result = await buildRoute(source, stops, currentTime, greenCostFn);

            const carbon = await calculateCarbonFootprint(
                result.orderedStops, source, vType, null
            );

            greenestResult = {
                routes: [{
                    driverIndex: 0,
                    driverName: 'Driver 1',
                    startLocation: { name: source.name, lat: source.lat, lng: source.lng },
                    orderedStops: result.orderedStops,
                    totalTime: result.totalTime,
                    totalDistance: result.totalDistance,
                    co2: carbon.co2Grams
                }]
            };
        }
    }

    // === BUILD COMPARISON ===
    let comparison = null;
    if (fastestResult && greenestResult) {
        const fastestTotalTime = fastestResult.routes.reduce((sum, r) => sum + r.totalTime, 0);
        const greenestTotalTime = greenestResult.routes.reduce((sum, r) => sum + r.totalTime, 0);
        const fastestTotalCO2 = fastestResult.routes.reduce((sum, r) => sum + r.co2, 0);
        const greenestTotalCO2 = greenestResult.routes.reduce((sum, r) => sum + r.co2, 0);

        const timeDifference = greenestTotalTime - fastestTotalTime; // seconds
        const co2SavedGrams = fastestTotalCO2 - greenestTotalCO2;
        const co2Savings = fastestTotalCO2 > 0
            ? Math.round((co2SavedGrams / fastestTotalCO2) * 10000) / 100
            : 0;

        comparison = {
            timeDifference,
            co2Savings,
            co2SavedGrams
        };
    }

    // === SAVE TO DATABASE ===
    const routeDoc = new Route({
        userId: req.user.id,
        source,
        stops,
        mode: mode || 'single',
        driverCount: driverCount || 1,
        drivers: drivers || [],
        vehicleType: vType,
        result: {
            fastest: fastestResult || { routes: [] },
            greenest: greenestResult || { routes: [] },
            comparison: comparison || {}
        }
    });

    await routeDoc.save();

    res.status(201).json({
        message: "Route optimized successfully",
        routeId: routeDoc._id,
        result: routeDoc.result
    });
}));

/* =======================
   GET /
   Returns all routes for the logged-in user (summary only)
======================= */
router.get('/', expressasynchandler(async (req, res) => {
    const routes = await Route.find({ userId: req.user.id })
        .sort({ createdAt: -1 })
        .select({
            _id: 1,
            'source.name': 1,
            stops: 1,
            mode: 1,
            driverCount: 1,
            vehicleType: 1,
            createdAt: 1,
            'result.fastest.routes': 1
        })
        .lean();

    // Transform to summary format
    const summaries = routes.map(route => ({
        _id: route._id,
        sourceName: route.source ? route.source.name : '',
        stopsCount: route.stops ? route.stops.length : 0,
        mode: route.mode,
        driverCount: route.driverCount,
        vehicleType: route.vehicleType,
        createdAt: route.createdAt,
        fastestTotalTime: (route.result &&
            route.result.fastest &&
            route.result.fastest.routes &&
            route.result.fastest.routes[0])
            ? route.result.fastest.routes[0].totalTime
            : null
    }));

    res.json({ routes: summaries });
}));

/* =======================
   GET /:id
   Returns full route document (only if owned by user)
======================= */
router.get('/:id', expressasynchandler(async (req, res) => {
    const route = await Route.findOne({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!route) {
        res.status(404);
        throw new Error("Route not found");
    }

    res.json({ route });
}));

/* =======================
   DELETE /:id
   Deletes a route (only if owned by user)
======================= */
router.delete('/:id', expressasynchandler(async (req, res) => {
    const route = await Route.findOneAndDelete({
        _id: req.params.id,
        userId: req.user.id
    });

    if (!route) {
        res.status(404);
        throw new Error("Route not found");
    }

    res.json({ message: "Route deleted successfully" });
}));

module.exports = router;
