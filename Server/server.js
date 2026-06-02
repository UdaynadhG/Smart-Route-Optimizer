// server.js
const express = require("express");
const mongoose = require("mongoose");
const cors = require('cors');
const app = express();
require("dotenv").config();

app.use(cors({
  origin: [
    "http://localhost:5173",
    "http://localhost:5174",
    "https://smart-route-optimizer.vercel.app"
  ],
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
  credentials: true
}));

app.use(express.json());

const port = process.env.PORT || 4000;

// Mount API routes
const Userapi = require("./APIs/userAPIs");
app.use("/user-auth", Userapi);

const routeAPIs = require('./APIs/routeAPIs');
const authenticate = require('./middleware/verifyToken');
app.use('/api/routes', authenticate, routeAPIs);

// Error handler
app.use((err, req, res, next) => {
  console.log("err object in express error handle: ", err);
  res.status(res.statusCode === 200 ? 500 : res.statusCode).send({ message: err.message });
});

// DB CONNECTION & SERVER START
mongoose.connect(process.env.DBURL)
.then(() => {
    console.log("Connected to MongoDB");
    app.listen(port, () => console.log(`Server running on port ${port}`));
})
.catch(err => console.error(err));
