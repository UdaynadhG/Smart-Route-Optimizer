const mongoose = require('mongoose');

const stopSchema = new mongoose.Schema({
    name: { type: String, required: true },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    category: { type: String, default: 'general' },
    categoryClass: { type: String, default: 'place' },
    deadline: { type: Date, default: null }
});

const driverRouteSchema = new mongoose.Schema({
    driverIndex: { type: Number, required: true },
    driverName: { type: String },
    startLocation: { name: String, lat: Number, lng: Number },
    orderedStops: [{
        name: String,
        lat: Number,
        lng: Number,
        category: String,
        deadline: Date,
        explanation: String
    }],
    totalTime: Number,
    totalDistance: Number,
    co2: Number
});

const routeSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    source: {
        name: { type: String, required: true },
        lat: { type: Number, required: true },
        lng: { type: Number, required: true }
    },
    stops: [stopSchema],    
    mode: { type: String, enum: ['single', 'multi'], default: 'single' },
    driverCount: { type: Number, default: 1 },
    drivers: [{
        name: String,
        startLat: Number,
        startLng: Number
    }],
    vehicleType: { type: String, default: 'petrol_car' },
    result: {
        fastest: { routes: [driverRouteSchema] },
        greenest: { routes: [driverRouteSchema] },
        comparison: {
            timeDifference: Number,
            co2Savings: Number,
            co2SavedGrams: Number
        }
    },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Route', routeSchema);
