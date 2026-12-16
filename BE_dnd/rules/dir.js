const path = require("path");

// Where the downloaded rules data is kept (never in git).
const rulesDir = () => process.env.RULES_DIR || path.join(__dirname, "../data/rules");

module.exports = { rulesDir };
