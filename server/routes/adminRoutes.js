const express = require("express");
const router = express.Router();
const { getDashboard } = require("../controllers/adminController");
const { getAnalytics, getVisitors, getVisitorJourney } = require("../controllers/analyticsController");
const { protect, adminOnly } = require("../middlewares/auth");

router.get("/dashboard", protect, adminOnly, getDashboard);
router.get("/analytics", protect, adminOnly, getAnalytics);
router.get("/analytics/visitors", protect, adminOnly, getVisitors);
router.get("/analytics/visitors/:visitorId", protect, adminOnly, getVisitorJourney);

module.exports = router;
