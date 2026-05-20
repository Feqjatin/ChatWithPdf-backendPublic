// index.js

const express = require('express');
const cors = require('cors');
const { connectToDB } = require('./config/services');
const apiRoutes = require('./routes/api');

const app = express();
const port = 3001;

// --- Middlewares ---
app.use(cors());
app.use(express.json());

// --- API Routes ---
// All routes defined in routes/api.js will be prefixed with /api
app.use('/api', apiRoutes);

// --- Server Start ---
async function startServer() {
    try {
        await connectToDB(); // Connect to the database first
        app.listen(port, () => {
            console.log(`Backend server is running on http://localhost:${port}`);
        });
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
}

startServer();