const db = require('../config/db');

let cachedBrand = null;
let cacheTimestamp = 0;
const BRAND_CACHE_TTL_MS = 60 * 1000;

/**
 * GET /api/brand/active
 * Fetches the active brand configuration where brand_status = 1
 */
const getActiveBrand = async (req, res) => {
    try {
        const now = Date.now();
        if (cachedBrand && (now - cacheTimestamp) < BRAND_CACHE_TTL_MS) {
            return res.status(200).json({
                success: true,
                data: cachedBrand
            });
        }

        const query = 'SELECT * FROM tbl_brand_config WHERE brand_status = 1 LIMIT 1';
        const [rows] = await db.execute(query);

        if (!rows || rows.length === 0) {
            console.warn('⚠️ Brand Configuration: No active brand found in tbl_brand_config');
            return res.status(404).json({
                success: false,
                message: 'No active brand configuration found'
            });
        }

        const activeBrand = rows[0];
        cachedBrand = activeBrand;
        cacheTimestamp = now;

        return res.status(200).json({
            success: true,
            data: activeBrand
        });
    } catch (err) {
        console.error('❌ Error fetching brand configuration:', err);
        if (cachedBrand) {
            return res.status(200).json({
                success: true,
                data: cachedBrand
            });
        }
        return res.status(500).json({
            success: false,
            message: 'Internal server error while fetching brand configuration'
        });
    }
};

module.exports = {
    getActiveBrand
};
