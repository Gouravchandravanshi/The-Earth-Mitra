const express = require("express");
const router = express.Router();
const { trackPageView } = require("../controllers/analyticsController");

// Public: the storefront reports each page a visitor opens.
router.post("/pageview", trackPageView);

module.exports = router;
