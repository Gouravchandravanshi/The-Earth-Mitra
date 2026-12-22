const express = require("express");
const router = express.Router();
const { getDashboard } = require("../controllers/adminController");
const { getAnalytics } = require("../controllers/analyticsController");
const { protect, adminOnly } = require("../middlewares/auth");

router.get("/dashboard", protect, adminOnly, getDashboard);
router.get("/analytics", protect, adminOnly, getAnalytics);

module.exports = router;
