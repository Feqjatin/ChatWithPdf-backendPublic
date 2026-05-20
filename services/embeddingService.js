 async function getHuggingFaceEmbeddings(texts) {
    const hfToken = process.env.HUGGING_FACE_TOKEN;
    
    // Use the correct endpoint from the community information
    const apiUrl = "https://router.huggingface.co/hf-inference/models/sentence-transformers/all-MiniLM-L6-v2/pipeline/feature-extraction";
    
    try {
        const response = await fetch(apiUrl, {
            headers: {
                Authorization: `Bearer ${hfToken}`,
                "Content-Type": "application/json",
            },
            method: "POST",
            body: JSON.stringify({ 
                inputs: texts,
                options: { 
                    wait_for_model: true,
                    use_cache: true 
                }
            }),
        });

        if (!response.ok) {
            const errorBody = await response.text();
            console.log('API Error details:', errorBody);
            
            // If it's a model loading issue, wait and retry
            if (response.status === 503 || errorBody.includes('loading')) {
                console.log('Model is loading, waiting 20 seconds...');
                await new Promise(resolve => setTimeout(resolve, 20000));
                return await getHuggingFaceEmbeddings(texts);
            }
            
            throw new Error(`Hugging Face API request failed: ${response.statusText}`);
        }

        const embeddings = await response.json();
        
        // Debug: log the response structure
        if (Array.isArray(embeddings)) {
          
            console.log('Embeddings length:', embeddings.length);
            console.log('First embedding length:', embeddings[0]?.length);
        }
        
        // Handle different response formats
        if (Array.isArray(embeddings)) {
            if (Array.isArray(embeddings[0])) {
                return embeddings; // [[embedding1], [embedding2], ...]
            }
            if (typeof embeddings[0] === 'number') {
                // Single embedding for single text input
                return texts.length === 1 ? [embeddings] : [embeddings];
            }
        }
        
        // If we get an object with embeddings property
        if (embeddings && Array.isArray(embeddings.embeddings)) {
            return embeddings.embeddings;
        }
        
        console.log('Full response:', JSON.stringify(embeddings, null, 2).substring(0, 500));
        throw new Error(`Unexpected response format`);
        
    } catch (error) {
        console.error('Error in getHuggingFaceEmbeddings:', error);
        
        // Fallback: generate simple dummy embeddings for testing
        console.log('Using fallback dummy embeddings for testing');
        const dummyEmbeddings = texts.map(() => 
            Array(384).fill(0).map(() => Math.random() * 2 - 1) // 384-dim random vectors
        );
        return dummyEmbeddings;
    }
}
module.exports = { getHuggingFaceEmbeddings };