 

function chunkText(text, chunkSize = 500, overlap = 100) {
    const chunks = [];
    if (!text) return chunks;

    for (let i = 0; i < text.length; i += chunkSize - overlap) {
        chunks.push(text.substring(i, i + chunkSize));
    }
    return chunks;
}

module.exports = { chunkText };