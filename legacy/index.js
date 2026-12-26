const express = require('express');
const app = express();
const PORT = 3000;

// Serve a basic text response
app.get('/', (req, res) => {
    res.send('Express server is running!');
});

// Start the server (this is what keeps the app running!)
app.listen(PORT, () => {
    console.log(`Server is listening on http://localhost:${PORT}`);
});