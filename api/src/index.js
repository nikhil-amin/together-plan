// Runs the API on your computer: npm start (or npm run dev to restart on changes).
const mongoose = require('mongoose');

const { load } = require('./config');
const { createApp } = require('./app');

async function main() {
    const config = load();
    await mongoose.connect(config.mongoUrl);
    createApp(config).listen(config.port, () => {
        console.log(`TogetherPlan API on http://localhost:${config.port}/api`);
    });
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
