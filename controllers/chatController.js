const pdf = require('pdf-parse');
const { v4: uuidv4 } = require('uuid');
const { getHuggingFaceEmbeddings } = require('../services/embeddingService');
const { chunkText } = require('../utils/textUtils');
const { pineconeIndex, groq, getConversationsCollection } = require('../config/services');

/**
 * Accurately extracts text from each page of a PDF using the 'pdf-parse' library's
 * pagerender callback.
 * @param {Buffer} buffer - The PDF file buffer.
 * @returns {Promise<string[]>} A promise that resolves to an array of strings (text per page).
 */
async function getTextByPage(buffer) {
    const pagesText = [];
    const options = {
        pagerender: async (pageData) => {
            if (!pageData.getTextContent) {
                pagesText.push(''); // Handle empty pages
                return;
            }
            const textContent = await pageData.getTextContent();
            const text = textContent.items.map(item => item.str).join(' ');
            pagesText.push(text);
        }
    };
    await pdf(buffer, options);
    return pagesText;
}

const handlePdfUpload = async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ message: 'No file uploaded.' });
    }
    const docId = uuidv4();
    console.log(`Starting processing for new document: ${docId}`);

    try {
        const conversationsCollection = getConversationsCollection();
        
        const pagesText = await getTextByPage(req.file.buffer);
        const allChunksWithPages = [];

        pagesText.forEach((pageText, pageIndex) => {
            if (pageText.trim().length > 0) {
                const chunks = chunkText(pageText);
                chunks.forEach(chunk => {
                    allChunksWithPages.push({
                        text: chunk,
                        pageNumber: pageIndex + 1 // 1-based index for pages
                    });
                });
            }
        });
        console.log(`[${docId}] PDF extracted into ${allChunksWithPages.length} chunks across ${pagesText.length} pages.`);

        const textToEmbed = allChunksWithPages.map(chunk => chunk.text);
        const embeddings = await getHuggingFaceEmbeddings(textToEmbed);
        console.log(`[${docId}] ${embeddings.length} vector embeddings created.`);

        const vectors = allChunksWithPages.map((chunkObj, index) => ({
            id: `${docId}-chunk-${index}`,
            values: embeddings[index],
            metadata: {
                text: chunkObj.text,
                pageNumber: chunkObj.pageNumber,
                docId,
            },
        }));

        await pineconeIndex.upsert(vectors);
        console.log(`[${docId}] Vectors upserted to Pinecone.`);

        await conversationsCollection.insertOne({
            _id: docId,
            originalFilename: req.file.originalname,
            createdAt: new Date(),
            history: [],
        });
        console.log(`[${docId}] Chat history created in MongoDB.`);

        res.status(200).json({ message: 'File processed successfully.', filename: docId });

    } catch (error) {
        console.error(`[${docId}] Error during file processing:`, error);
        res.status(500).json({ message: 'An error occurred during file processing.' });
    }
};

const handleChatMessage = async (req, res) => {
    const { query, filename: docId } = req.body;
    if (!query || !docId) {
        return res.status(400).json({ message: 'Query and document ID are required.' });
    }

    try {
        const conversationsCollection = getConversationsCollection();
        const queryEmbedding = await getHuggingFaceEmbeddings([query]);

        const queryResponse = await pineconeIndex.query({
            vector: queryEmbedding[0],
            topK: 5, // Get the top 5 most relevant chunks
            filter: { docId: { $eq: docId } },
            includeMetadata: true,
        });

        const contextChunks = queryResponse.matches.map(match => match.metadata);
        let context = "No relevant context found in the document.";
        let citations = [];

        if (contextChunks.length > 0) {
            // THE FIX: Reverted to the more direct context-building method.
            // This joins the text from the top matching chunks, regardless of page, for a richer context.
            context = contextChunks.map(chunk => chunk.text).join('\n\n---\n\n');

            // The citation logic remains correct, gathering all unique pages from the top chunks.
            const pageNumbers = contextChunks.map(chunk => chunk.pageNumber);
            citations = [...new Set(pageNumbers)].sort((a, b) => a - b);
            
            console.log(`[${docId}] Context built from ${contextChunks.length} chunks. Relevant pages: ${citations.join(', ')}`);
        } else {
            console.log(`[${docId}] No context chunks found for query "${query}"`);
        }
        
        const conversation = await conversationsCollection.findOne({ _id: docId });
        const history = conversation ? conversation.history : [];

        const messages = [
            {
                role: 'system',
                content: `You are an intelligent assistant. Based ONLY on the provided CONTEXT, answer the user's QUESTION. If the answer is not in the context, say "I cannot find this information in the document."\n\nCONTEXT: """${context}"""`
            },
            ...history,
            { role: 'user', content: query }
        ];
        
        const chatCompletion = await groq.chat.completions.create({
            messages,
            model: "llama-3.1-8b-instant",
        });
        
        const aiResponseText = chatCompletion.choices[0]?.message?.content || "Sorry, I couldn't generate a response.";

        await conversationsCollection.updateOne(
            { _id: docId },
            {
                $push: { history: { $each: [{ role: 'user', content: query }, { role: 'assistant', content: aiResponseText }], $slice: -20 }}
            }
        );

        res.status(200).json({ response: aiResponseText, citations: citations });

    } catch (error) {
        console.error(`[${docId}] Error during chat processing:`, error);
        res.status(500).json({ message: 'Failed to get response from AI model.' });
    }
};

module.exports = {
    handlePdfUpload,
    handleChatMessage
};

