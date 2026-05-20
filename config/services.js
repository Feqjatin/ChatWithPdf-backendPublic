 

require('dotenv').config();
const { Pinecone } = require('@pinecone-database/pinecone');
const { MongoClient } = require('mongodb');
const Groq = require('groq-sdk');
const admin = require('firebase-admin');

 
 
 
const mongoClient = new MongoClient(process.env.MONGO_URI);
let conversationsCollection;

async function connectToDB() {
    if (conversationsCollection) return conversationsCollection;
    try {
        await mongoClient.connect();
        console.log("Successfully connected to MongoDB Atlas!");
        const db = mongoClient.db("pdf_chatbot_db");
        conversationsCollection = db.collection("conversations");
        return conversationsCollection;
    } catch (error) {
        console.error("Failed to connect to MongoDB", error);
        process.exit(1);
    }
}

 
const pinecone = new Pinecone({ apiKey: process.env.PINECONE_API_KEY });
const pineconeIndex = pinecone.index(process.env.PINECONE_INDEX_NAME);

 
const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

module.exports = {
 
    connectToDB,
    getConversationsCollection: () => conversationsCollection,
    pineconeIndex,
    groq,
};