const pool = require('../config/db');

async function resolveEmployeeMatchValues(empIds) {
    if (!empIds || empIds.length === 0) return [];
    const values = new Set(empIds.map(id => String(id).trim()).filter(Boolean));
    const [rows] = await pool.query(
        'SELECT emp_id, e_first_name FROM tbl_employee WHERE emp_id IN (?)',
        [empIds]
    );
    rows.forEach(r => {
        if (r.emp_id != null) values.add(String(r.emp_id).trim());
        if (r.e_first_name) values.add(String(r.e_first_name).trim());
    });
    return Array.from(values);
}

async function resolveBranchFilterValues(branchIds) {
    if (!branchIds || branchIds.length === 0) return [];
    const values = new Set(branchIds.map(id => String(id).trim()).filter(Boolean));
    const [rows] = await pool.query(
        'SELECT b_id, branch_name FROM tbl_branch WHERE b_id IN (?)',
        [branchIds]
    );
    rows.forEach(r => {
        if (r.b_id != null) values.add(String(r.b_id).trim());
        if (r.branch_name) values.add(String(r.branch_name).trim());
    });
    return Array.from(values);
}

async function buildReportFilterClause({
    from_date,
    to_date,
    branch,
    mechanic,
    advisor,
    repair_types,
    insurance_companies,
    labour_codes,
    service_type
}) {
    let whereClause = 'WHERE i.inv_inv_date >= ? AND i.inv_inv_date <= ?';
    const params = [from_date, to_date];

    if (branch && branch.length > 0) {
        const branchVals = await resolveBranchFilterValues(branch);
        if (branchVals.length > 0) {
            whereClause += ' AND i.inv_branch IN (?)';
            params.push(branchVals);
        }
    }

    if (mechanic && mechanic.length > 0) {
        const mechVals = await resolveEmployeeMatchValues(mechanic);
        if (mechVals.length > 0) {
            whereClause += ' AND i.inv_mechna IN (?)';
            params.push(mechVals);
        }
    }

    if (advisor && advisor.length > 0) {
        const advVals = await resolveEmployeeMatchValues(advisor);
        if (advVals.length > 0) {
            whereClause += ' AND i.inv_advisername IN (?)';
            params.push(advVals);
        }
    }

    if (repair_types && repair_types.length > 0) {
        whereClause += ' AND i.inv_repair_typ IN (?)';
        params.push(repair_types);
    }

    if (insurance_companies && insurance_companies.length > 0) {
        whereClause += ' AND i.insurance_id IN (?)';
        params.push(insurance_companies);
    }

    const trimmedLabourCodes = (labour_codes || []).map(c => String(c || '').trim()).filter(Boolean);
    if (trimmedLabourCodes.length > 0) {
        whereClause += ' AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc_f WHERE lc_f.ic_inv_id = i.inv_id AND TRIM(lc_f.lc_lab_code) IN (?))';
        params.push(trimmedLabourCodes);
    }

    if (service_type && service_type !== 'ALL') {
        if (service_type === 'Paid Service') {
            whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc_s WHERE lc_s.ic_inv_id = i.inv_id AND TRIM(LOWER(COALESCE(lc_s.lc_type, ''))) IN ('paid service', 'cash'))";
        } else if (service_type === 'Free Service') {
            whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc_s WHERE lc_s.ic_inv_id = i.inv_id AND TRIM(LOWER(COALESCE(lc_s.lc_type, ''))) IN ('free service', 'free'))";
        } else if (service_type === 'Expense') {
            whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc_s WHERE lc_s.ic_inv_id = i.inv_id AND TRIM(LOWER(COALESCE(lc_s.lc_type, ''))) = 'expense')";
        } else {
            whereClause += ' AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc_s WHERE lc_s.ic_inv_id = i.inv_id AND TRIM(lc_s.lc_type) = ?)';
            params.push(service_type.trim());
        }
    }

    let itemConditions = '';
    const itemParams = [];
    if (trimmedLabourCodes.length > 0) {
        itemConditions += ' AND TRIM(lc.lc_lab_code) IN (?)';
        itemParams.push(trimmedLabourCodes);
    }
    if (service_type && service_type !== 'ALL') {
        if (service_type === 'Paid Service') {
            itemConditions += " AND TRIM(LOWER(COALESCE(lc.lc_type, ''))) IN ('paid service', 'cash')";
        } else if (service_type === 'Free Service') {
            itemConditions += " AND TRIM(LOWER(COALESCE(lc.lc_type, ''))) IN ('free service', 'free')";
        } else if (service_type === 'Expense') {
            itemConditions += " AND TRIM(LOWER(COALESCE(lc.lc_type, ''))) = 'expense'";
        } else {
            itemConditions += ' AND TRIM(lc.lc_type) = ?';
            itemParams.push(service_type.trim());
        }
    }

    return { whereClause, params, itemConditions, itemParams, trimmedLabourCodes };
}

// Job Card Summary not SP
// exports.getJobCardSummary = async (req, res) => {
//     try {
//         const { from_date, to_date, branch, mechanic, advisor, repair_types, insurance_companies, service_type, page = 1, pageSize = 10 } = req.body;
//         const offset = (page - 1) * pageSize;

//         // Base Filter
//         let whereClause = 'WHERE i.inv_inv_date >= ? AND i.inv_inv_date <= ?';
//         const params = [`${from_date} 00:00:00`, `${to_date} 23:59:59`];

//         if (branch && branch.length > 0) {
//             whereClause += ' AND i.inv_branch IN (?)';
//             params.push(branch);
//         }
//         if (mechanic && mechanic.length > 0) {
//             whereClause += ' AND (i.inv_mechna IN (?) OR i.inv_mechna IN (SELECT e_first_name FROM tbl_employee WHERE emp_id IN (?)))';
//             params.push(mechanic, mechanic);
//         }
//         if (advisor && advisor.length > 0) {
//             whereClause += ' AND (i.inv_advisername IN (?) OR i.inv_advisername IN (SELECT e_first_name FROM tbl_employee WHERE emp_id IN (?)))';
//             params.push(advisor, advisor);
//         }
//         if (repair_types && repair_types.length > 0) { whereClause += ' AND i.inv_repair_typ IN (?)'; params.push(repair_types); }
//         if (insurance_companies && insurance_companies.length > 0) { whereClause += ' AND i.insurance_id IN (?)'; params.push(insurance_companies); }

//         if (service_type && service_type !== 'ALL') {
//             if (service_type === 'Paid Service') {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND (lc.lc_type = 'Paid Service' OR lc.lc_type = 'Cash'))";
//             } else if (service_type === 'Free Service') {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND (lc.lc_type = 'Free Service' OR lc.lc_type = 'Free'))";
//             } else if (service_type === 'Expense') {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND (lc.lc_type = 'Expense' OR lc.lc_type = 'expense'))";
//             } else {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND lc.lc_type = ?)";
//                 params.push(service_type);
//             }
//         }

//         // SQL Queries
//         const totalsQuery = `
//             SELECT 
//                 COUNT(*) as total_count,
//                 COALESCE(SUM(CASE WHEN i.inv_repair_typ LIKE '%Free%' THEN 1 ELSE 0 END), 0) as total_free_service,
//                 COALESCE(SUM(CASE WHEN i.inv_repair_typ NOT LIKE '%Free%' THEN 1 ELSE 0 END), 0) as total_paid_service,
//                 COALESCE(SUM(CAST(NULLIF(i.inv_taxtotal, '') AS DECIMAL(12,2))), 0) as header_total_taxable,
//                 COALESCE(SUM(CAST(NULLIF(i.inv_disc_total, '') AS DECIMAL(12,2))), 0) as header_total_discount,
//                 COALESCE(SUM(CAST(NULLIF(i.inv_sgstotal, '') AS DECIMAL(12,2))), 0) as header_total_sgst,
//                 COALESCE(SUM(CAST(NULLIF(i.inv_gsttotal, '') AS DECIMAL(12,2))), 0) as header_total_cgst,
//                 COALESCE(SUM(CAST(NULLIF(i.inv_cesstotal, '') AS DECIMAL(12,2))), 0) as header_total_kfc,
//                 COALESCE(SUM(CAST(NULLIF(i.inv_total, '') AS DECIMAL(12,2))), 0) as header_grand_total
//             FROM tbl_invoice_labour i
//             ${whereClause}
//         `;

//         const detailedTotalsQuery = `
//             SELECT 
//                 COALESCE(SUM(CASE WHEN lc.lc_type = 'labour' THEN CAST(NULLIF(lc.lc_tax_amunt, '') AS DECIMAL(12,2)) ELSE 0 END), 0) as labour_taxable,
//                 COALESCE(SUM(CASE WHEN lc.lc_type = 'spare' OR lc.lc_type = 'parts' THEN CAST(NULLIF(lc.lc_tax_amunt, '') AS DECIMAL(12,2)) ELSE 0 END), 0) as parts_taxable,
//                 COALESCE(SUM(CASE WHEN lc.lc_type = 'labour' THEN (CAST(NULLIF(lc.lc_sgst_a, '') AS DECIMAL(12,2)) + CAST(NULLIF(lc.lc_cgst_a, '') AS DECIMAL(12,2))) ELSE 0 END), 0) as labour_gst,
//                 COALESCE(SUM(CASE WHEN lc.lc_type = 'spare' OR lc.lc_type = 'parts' THEN (CAST(NULLIF(lc.lc_sgst_a, '') AS DECIMAL(12,2)) + CAST(NULLIF(lc.lc_cgst_a, '') AS DECIMAL(12,2))) ELSE 0 END), 0) as parts_gst,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_tax_amunt, '') AS DECIMAL(12,2))), 0) as total_taxable,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_disc, '') AS DECIMAL(12,2))), 0) as total_discount,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_sgst_a, '') AS DECIMAL(12,2))), 0) as total_sgst,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_cgst_a, '') AS DECIMAL(12,2))), 0) as total_cgst,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_cess, '') AS DECIMAL(12,2))), 0) as total_kfc,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_amount, '') AS DECIMAL(12,2))), 0) as grand_total
//             FROM tbl_invoice_labour_cost lc
//             JOIN tbl_invoice_labour i ON i.inv_id = lc.ic_inv_id
//             ${whereClause}
//         `;

//         const mainQuery = `
//             SELECT i.*, b.branch_name, COALESCE(e.e_first_name, i.inv_mechna) as mechanic_name, COALESCE(a.e_first_name, i.inv_advisername) as advisor_name, ic.icompany_name
//             FROM tbl_invoice_labour i
//             LEFT JOIN tbl_branch b ON i.inv_branch = b.b_id
//             LEFT JOIN tbl_employee e ON i.inv_mechna = e.emp_id
//             LEFT JOIN tbl_employee a ON i.inv_advisername = a.emp_id
//             LEFT JOIN tbl_insurance_company ic ON i.insurance_id = ic.com_id
//             ${whereClause}
//             ORDER BY i.inv_inv_date DESC, i.inv_id DESC
//             LIMIT ? OFFSET ?
//         `;

//         // Execute queries in parallel for maximum speed
//         const [
//             [totalsRows],
//             [detailedRows],
//             [rows]
//         ] = await Promise.all([
//             pool.query(totalsQuery, params),
//             pool.query(detailedTotalsQuery, params),
//             pool.query(mainQuery, [...params, parseInt(pageSize), parseInt(offset)])
//         ]);

//         const totalsResult = totalsRows[0];
//         const detailed = detailedRows[0];
//         const totalCount = totalsResult.total_count || 0;

//         const totals = {
//             total_paid_service: parseFloat(totalsResult.total_paid_service || 0),
//             total_free_service: parseFloat(totalsResult.total_free_service || 0),
//             total_expense: parseFloat(totalsResult.total_expense || 0),
//             total_discount: parseFloat(totalsResult.header_total_discount || 0),
//             total_taxable: parseFloat(totalsResult.header_total_taxable || 0),
//             total_sgst: parseFloat(totalsResult.header_total_sgst || 0),
//             total_cgst: parseFloat(totalsResult.header_total_cgst || 0),
//             total_kfc: parseFloat(totalsResult.header_total_kfc || 0),
//             grand_total: parseFloat(totalsResult.header_grand_total || 0),
//             labour_taxable: parseFloat(detailed.labour_taxable || 0),
//             parts_taxable: parseFloat(detailed.parts_taxable || 0),
//             labour_amount: parseFloat(detailed.labour_taxable || 0) + parseFloat(detailed.labour_gst || 0),
//             parts_amount: parseFloat(detailed.parts_taxable || 0) + parseFloat(detailed.parts_gst || 0),
//             total_gst: parseFloat(totalsResult.header_total_sgst || 0) + parseFloat(totalsResult.header_total_cgst || 0)
//         };

//         res.json({ data: rows, total: totalCount, totals, page: parseInt(page), pageSize: parseInt(pageSize) });
//     } catch (err) {
//         console.error('getJobCardSummary error:', err);
//         res.status(500).json({ message: 'Server error', error: err.message });
//     }
// };

// Job Card Summary (Fast indexed query supporting multi-select filters)
exports.getJobCardSummary = async (req, res) => {
    try {
        const { from_date, to_date, branch, mechanic, advisor, repair_types, insurance_companies, service_type, page = 1, pageSize = 10 } = req.body;
        const limit = parseInt(pageSize) || 10;
        const offset = ((parseInt(page) || 1) - 1) * limit;

        const { whereClause, params } = await buildReportFilterClause({
            from_date, to_date, branch, mechanic, advisor, repair_types, insurance_companies, service_type
        });

        const totalsQuery = `
            SELECT 
                COUNT(*) as total_count,
                COALESCE(SUM(CASE WHEN i.inv_repair_typ LIKE '%Free%' THEN 1 ELSE 0 END), 0) as total_free_service,
                COALESCE(SUM(CASE WHEN i.inv_repair_typ NOT LIKE '%Free%' THEN 1 ELSE 0 END), 0) as total_paid_service,
                COALESCE(SUM(CAST(NULLIF(TRIM(i.inv_taxtotal), '') AS DECIMAL(12,2))), 0) as header_total_taxable,
                COALESCE(SUM(CAST(NULLIF(TRIM(i.inv_disc_total), '') AS DECIMAL(12,2))), 0) as header_total_discount,
                COALESCE(SUM(CAST(NULLIF(TRIM(i.inv_sgstotal), '') AS DECIMAL(12,2))), 0) as header_total_sgst,
                COALESCE(SUM(CAST(NULLIF(TRIM(i.inv_gsttotal), '') AS DECIMAL(12,2))), 0) as header_total_cgst,
                COALESCE(SUM(CAST(NULLIF(TRIM(i.inv_cesstotal), '') AS DECIMAL(12,2))), 0) as header_total_kfc,
                COALESCE(SUM(CAST(NULLIF(TRIM(i.inv_total), '') AS DECIMAL(12,2))), 0) as header_grand_total
            FROM tbl_invoice_labour i
            ${whereClause}
        `;

        const detailedTotalsQuery = `
            SELECT 
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) = 'labour' THEN CAST(NULLIF(TRIM(lc.lc_tax_amunt), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as labour_taxable,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) IN ('spare', 'parts') THEN CAST(NULLIF(TRIM(lc.lc_tax_amunt), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as parts_taxable,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) = 'labour' THEN (CAST(NULLIF(TRIM(lc.lc_sgst_a), '') AS DECIMAL(12,2)) + CAST(NULLIF(TRIM(lc.lc_cgst_a), '') AS DECIMAL(12,2))) ELSE 0 END), 0) as labour_gst,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) IN ('spare', 'parts') THEN (CAST(NULLIF(TRIM(lc.lc_sgst_a), '') AS DECIMAL(12,2)) + CAST(NULLIF(TRIM(lc.lc_cgst_a), '') AS DECIMAL(12,2))) ELSE 0 END), 0) as parts_gst,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) NOT IN ('free service', 'free', 'expense') THEN CAST(NULLIF(TRIM(lc.lc_rate), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as total_paid_amount,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) IN ('free service', 'free') THEN CAST(NULLIF(TRIM(lc.lc_rate), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as total_free_amount,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) = 'expense' THEN CAST(NULLIF(TRIM(lc.lc_rate), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as total_expense_amount
            FROM tbl_invoice_labour_cost lc
            JOIN tbl_invoice_labour i ON i.inv_id = lc.ic_inv_id
            ${whereClause}
        `;

        const mainQuery = `
            SELECT i.*, b.branch_name, COALESCE(e.e_first_name, i.inv_mechna) as mechanic_name, COALESCE(a.e_first_name, i.inv_advisername) as advisor_name, ic.icompany_name
            FROM tbl_invoice_labour i
            LEFT JOIN tbl_branch b ON i.inv_branch = b.b_id
            LEFT JOIN tbl_employee e ON i.inv_mechna = e.emp_id
            LEFT JOIN tbl_employee a ON i.inv_advisername = a.emp_id
            LEFT JOIN tbl_insurance_company ic ON i.insurance_id = ic.com_id
            ${whereClause}
            ORDER BY i.inv_inv_date DESC, i.inv_id DESC
            LIMIT ? OFFSET ?
        `;

        const [
            [totalsRows],
            [detailedRows],
            [rows]
        ] = await Promise.all([
            pool.query(totalsQuery, params),
            pool.query(detailedTotalsQuery, params),
            pool.query(mainQuery, [...params, limit, offset])
        ]);

        const totalsResult = totalsRows[0];
        const detailed = detailedRows[0];
        const totalCount = totalsResult.total_count || 0;

        // Fetch DB-computed service amounts per invoice directly from tbl_invoice_labour_cost
        const serviceAmountMap = new Map();
        if (rows.length > 0) {
            const invIds = rows.map(r => r.inv_id);
            const chunkSize = 5000;
            for (let i = 0; i < invIds.length; i += chunkSize) {
                const chunk = invIds.slice(i, i + chunkSize);
                const [svcRows] = await pool.query(
                    `SELECT
                        ic_inv_id,
                        COALESCE(SUM(CASE
                            WHEN TRIM(LOWER(COALESCE(lc_type, ''))) NOT IN ('free service', 'free', 'expense')
                            THEN CAST(NULLIF(TRIM(lc_rate), '') AS DECIMAL(12,2))
                            ELSE 0
                        END), 0) AS paid_service_amount,
                        COALESCE(SUM(CASE
                            WHEN TRIM(LOWER(COALESCE(lc_type, ''))) IN ('free service', 'free')
                            THEN CAST(NULLIF(TRIM(lc_rate), '') AS DECIMAL(12,2))
                            ELSE 0
                        END), 0) AS free_service_amount,
                        COALESCE(SUM(CASE
                            WHEN TRIM(LOWER(COALESCE(lc_type, ''))) = 'expense'
                            THEN CAST(NULLIF(TRIM(lc_rate), '') AS DECIMAL(12,2))
                            ELSE 0
                        END), 0) AS expense_service_amount
                     FROM tbl_invoice_labour_cost
                     WHERE ic_inv_id IN (?)
                     GROUP BY ic_inv_id`,
                    [chunk]
                );
                svcRows.forEach(s => serviceAmountMap.set(s.ic_inv_id, s));
            }
        }

        rows.forEach(r => {
            const svc = serviceAmountMap.get(r.inv_id);
            r.paid_service_amount = svc ? Number(svc.paid_service_amount || 0).toFixed(2) : '0.00';
            r.free_service_amount = svc ? Number(svc.free_service_amount || 0).toFixed(2) : '0.00';
            r.expense_service_amount = svc ? Number(svc.expense_service_amount || 0).toFixed(2) : '0.00';
        });

        const totals = {
            total_count: Number(totalCount),
            total_paid_service: parseFloat(totalsResult.total_paid_service || 0),
            total_free_service: parseFloat(totalsResult.total_free_service || 0),
            total_expense: parseFloat(totalsResult.total_expense || 0),
            total_paid_amount: parseFloat(detailed.total_paid_amount || 0),
            total_free_amount: parseFloat(detailed.total_free_amount || 0),
            total_expense_amount: parseFloat(detailed.total_expense_amount || 0),
            total_discount: parseFloat(totalsResult.header_total_discount || 0),
            total_taxable: parseFloat(totalsResult.header_total_taxable || 0),
            total_sgst: parseFloat(totalsResult.header_total_sgst || 0),
            total_cgst: parseFloat(totalsResult.header_total_cgst || 0),
            total_kfc: parseFloat(totalsResult.header_total_kfc || 0),
            grand_total: parseFloat(totalsResult.header_grand_total || 0),
            labour_taxable: parseFloat(detailed.labour_taxable || 0),
            parts_taxable: parseFloat(detailed.parts_taxable || 0),
            labour_amount: parseFloat(detailed.labour_taxable || 0) + parseFloat(detailed.labour_gst || 0),
            parts_amount: parseFloat(detailed.parts_taxable || 0) + parseFloat(detailed.parts_gst || 0),
            total_gst: parseFloat(totalsResult.header_total_sgst || 0) + parseFloat(totalsResult.header_total_cgst || 0)
        };

        res.json({ data: rows, total: totalCount, totals, page: parseInt(page), pageSize: limit });
    } catch (err) {
        console.error('getJobCardSummary error:', err);
        res.status(500).json({ message: 'Server error', error: err.message });
    }
};

// Job Card Statement not SP (flat table with same filters as Summary)
// exports.getJobCardStatement = async (req, res) => {
//     try {
//         const { from_date, to_date, branch, service_type, mechanic, advisor,
//             repair_types, insurance_companies, labour_codes, page = 1, pageSize = 10 } = req.body;
//         const offset = (page - 1) * pageSize;

//         // Base Filter
//         let whereClause = 'WHERE i.inv_inv_date >= ? AND i.inv_inv_date <= ?';
//         const params = [`${from_date} 00:00:00`, `${to_date} 23:59:59`];

//         if (branch && branch.length > 0) {
//             whereClause += ' AND i.inv_branch IN (?)';
//             params.push(branch);
//         }
//         if (mechanic && mechanic.length > 0) {
//             whereClause += ' AND (i.inv_mechna IN (?) OR i.inv_mechna IN (SELECT e_first_name FROM tbl_employee WHERE emp_id IN (?)))';
//             params.push(mechanic, mechanic);
//         }
//         if (advisor && advisor.length > 0) {
//             whereClause += ' AND (i.inv_advisername IN (?) OR i.inv_advisername IN (SELECT e_first_name FROM tbl_employee WHERE emp_id IN (?)))';
//             params.push(advisor, advisor);
//         }
//         if (repair_types && repair_types.length > 0) { whereClause += ' AND i.inv_repair_typ IN (?)'; params.push(repair_types); }
//         if (insurance_companies && insurance_companies.length > 0) { whereClause += ' AND i.insurance_id IN (?)'; params.push(insurance_companies); }

//         if (labour_codes && labour_codes.length > 0) {
//             whereClause += ' AND i.inv_id IN (SELECT ic_inv_id FROM tbl_invoice_labour_cost WHERE lc_lab_code IN (?))';
//             params.push(labour_codes);
//         }

//         if (service_type && service_type !== 'ALL') {
//             if (service_type === 'Paid Service') {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND (lc.lc_type = 'Paid Service' OR lc.lc_type = 'Cash'))";
//             } else if (service_type === 'Free Service') {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND (lc.lc_type = 'Free Service' OR lc.lc_type = 'Free'))";
//             } else if (service_type === 'Expense') {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND (lc.lc_type = 'Expense' OR lc.lc_type = 'expense'))";
//             } else {
//                 whereClause += " AND EXISTS (SELECT 1 FROM tbl_invoice_labour_cost lc WHERE lc.ic_inv_id = i.inv_id AND lc.lc_type = ?)";
//                 params.push(service_type);
//             }
//         }

//         let totalsParams = [...params];
//         let itemConditions = '';

//         if (labour_codes && labour_codes.length > 0) {
//             itemConditions += ' AND lc.lc_lab_code IN (?)';
//             totalsParams.push(labour_codes);
//         }

//         if (service_type && service_type !== 'ALL') {
//             if (service_type === 'Paid Service') {
//                 itemConditions += " AND (lc.lc_type = 'Paid Service' OR lc.lc_type = 'Cash')";
//             } else if (service_type === 'Free Service') {
//                 itemConditions += " AND (lc.lc_type = 'Free Service' OR lc.lc_type = 'Free')";
//             } else if (service_type === 'Expense') {
//                 itemConditions += " AND (lc.lc_type = 'Expense' OR lc.lc_type = 'expense')";
//             } else {
//                 itemConditions += " AND lc.lc_type = ?";
//                 totalsParams.push(service_type);
//             }
//         }

//         // SQL Queries
//         const totalsQuery = `
//             SELECT 
//                 COUNT(DISTINCT i.inv_id) as total_count,
//                 COUNT(lc.ic_inv_id) as total_labour_codes,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_tax_amunt, '') AS DECIMAL(12,2))), 0) as total_taxable,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_disc, '') AS DECIMAL(12,2))), 0) as total_discount,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_cess, '') AS DECIMAL(12,2))), 0) as total_kfc,
//                 COALESCE(SUM(CAST(NULLIF(lc.lc_amount, '') AS DECIMAL(12,2))), 0) as grand_total
//             FROM tbl_invoice_labour i
//             LEFT JOIN tbl_invoice_labour_cost lc ON i.inv_id = lc.ic_inv_id
//             ${whereClause}
//             ${itemConditions}
//         `;

//         const mainQuery = `
//             SELECT i.*, b.branch_name, COALESCE(e.e_first_name, i.inv_mechna) as mechanic_name, COALESCE(a.e_first_name, i.inv_advisername) as advisor_name, ic.icompany_name
//             FROM tbl_invoice_labour i
//             LEFT JOIN tbl_branch b ON i.inv_branch = b.b_id
//             LEFT JOIN tbl_employee e ON i.inv_mechna = e.emp_id
//             LEFT JOIN tbl_employee a ON i.inv_advisername = a.emp_id
//             LEFT JOIN tbl_insurance_company ic ON i.insurance_id = ic.com_id
//             ${whereClause}
//             ORDER BY i.inv_inv_date DESC, i.inv_id DESC
//             LIMIT ? OFFSET ?
//         `;

//         // Execute queries in parallel
//         const [
//             [totalsRows],
//             [rows]
//         ] = await Promise.all([
//             pool.query(totalsQuery, totalsParams),
//             pool.query(mainQuery, [...params, parseInt(pageSize), parseInt(offset)])
//         ]);

//         const totalsResult = totalsRows[0];
//         const totalCount = totalsResult.total_count || 0;

//         const totals = {
//             total_taxable: parseFloat(totalsResult.total_taxable || 0),
//             total_discount: parseFloat(totalsResult.total_discount || 0),
//             total_kfc: parseFloat(totalsResult.total_kfc || 0),
//             grand_total: parseFloat(totalsResult.grand_total || 0),
//             total_labour_codes: totalsResult.total_labour_codes || 0
//         };

//         let flattenedRows = [];
//         // 3. Attach labour items to the paginated rows efficiently
//         if (rows.length > 0) {
//             const invIds = rows.map(r => r.inv_id);
//             const [allItems] = await pool.query(
//                 'SELECT * FROM tbl_invoice_labour_cost WHERE ic_inv_id IN (?)',
//                 [invIds]
//             );

//             // Map items back to invoices and flatten
//             for (let inv of rows) {
//                 let items = allItems.filter(it => it.ic_inv_id === inv.inv_id);

//                 // If the user specifically filtered by labour codes, only show those items
//                 if (labour_codes && labour_codes.length > 0) {
//                     items = items.filter(it => labour_codes.includes(it.lc_lab_code));
//                 }

//                 // Filter items to only match the selected service type
//                 if (service_type && service_type !== 'ALL') {
//                     if (service_type === 'Paid Service') {
//                         items = items.filter(it => it.lc_type === 'Paid Service' || it.lc_type === 'Cash');
//                     } else if (service_type === 'Free Service') {
//                         items = items.filter(it => it.lc_type === 'Free Service' || it.lc_type === 'Free');
//                     } else if (service_type === 'Expense') {
//                         items = items.filter(it => it.lc_type === 'Expense' || it.lc_type === 'expense');
//                     } else {
//                         items = items.filter(it => it.lc_type === service_type);
//                     }
//                 }

//                 if (items.length > 0) {
//                     for (let it of items) {
//                         flattenedRows.push({
//                             ...inv,
//                             labour_code: `${it.lc_lb_name}(${it.lc_lab_code})`,
//                             inv_type: it.lc_type || inv.inv_type,
//                             inv_rate: it.lc_rate,
//                             inv_total: it.lc_amount,
//                             inv_disc_total: it.lc_disc,
//                             inv_taxtotal: it.lc_tax_amunt,
//                             inv_cesstotal: it.lc_cess
//                         });
//                     }
//                 } else {
//                     inv.labour_code = '';
//                     flattenedRows.push(inv);
//                 }
//             }
//         }

//         res.json({ data: flattenedRows, total: totalCount, totals, page: parseInt(page), pageSize: parseInt(pageSize) });
//     } catch (err) {
//         console.error('getJobCardStatement error:', err);
//         res.status(500).json({ message: 'Server error', error: err.message });
//     }
// };

// Job Card Statement (Fast indexed query supporting multi-select filters)
exports.getJobCardStatement = async (req, res) => {
    try {
        const { from_date, to_date, branch, service_type, mechanic, advisor,
            repair_types, insurance_companies, labour_codes, page = 1, pageSize = 10 } = req.body;
        const limit = parseInt(pageSize) || 10;
        const offset = ((parseInt(page) || 1) - 1) * limit;

        const { whereClause, params, itemConditions, itemParams, trimmedLabourCodes } = await buildReportFilterClause({
            from_date, to_date, branch, mechanic, advisor, repair_types, insurance_companies, labour_codes, service_type
        });

        const totalsQuery = `
            SELECT 
                COUNT(DISTINCT i.inv_id) as total_count,
                COUNT(lc.ic_inv_id) as total_labour_codes,
                COALESCE(SUM(CAST(NULLIF(TRIM(lc.lc_tax_amunt), '') AS DECIMAL(12,2))), 0) as total_taxable,
                COALESCE(SUM(CAST(NULLIF(TRIM(lc.lc_disc), '') AS DECIMAL(12,2))), 0) as total_discount,
                COALESCE(SUM(CAST(NULLIF(TRIM(lc.lc_cess), '') AS DECIMAL(12,2))), 0) as total_kfc,
                COALESCE(SUM(CAST(NULLIF(TRIM(lc.lc_amount), '') AS DECIMAL(12,2))), 0) as grand_total,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) NOT IN ('free service', 'free', 'expense') THEN CAST(NULLIF(TRIM(lc.lc_rate), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as total_paid_amount,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) IN ('free service', 'free') THEN CAST(NULLIF(TRIM(lc.lc_rate), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as total_free_amount,
                COALESCE(SUM(CASE WHEN TRIM(LOWER(COALESCE(lc.lc_type, ''))) = 'expense' THEN CAST(NULLIF(TRIM(lc.lc_rate), '') AS DECIMAL(12,2)) ELSE 0 END), 0) as total_expense_amount
            FROM tbl_invoice_labour i
            LEFT JOIN tbl_invoice_labour_cost lc ON i.inv_id = lc.ic_inv_id
            ${whereClause}
            ${itemConditions}
        `;

        const mainQuery = `
            SELECT i.*, b.branch_name, COALESCE(e.e_first_name, i.inv_mechna) as mechanic_name, COALESCE(a.e_first_name, i.inv_advisername) as advisor_name, ic.icompany_name
            FROM tbl_invoice_labour i
            LEFT JOIN tbl_branch b ON i.inv_branch = b.b_id
            LEFT JOIN tbl_employee e ON i.inv_mechna = e.emp_id
            LEFT JOIN tbl_employee a ON i.inv_advisername = a.emp_id
            LEFT JOIN tbl_insurance_company ic ON i.insurance_id = ic.com_id
            ${whereClause}
            ORDER BY i.inv_inv_date DESC, i.inv_id DESC
            LIMIT ? OFFSET ?
        `;

        const [
            [totalsRows],
            [rows]
        ] = await Promise.all([
            pool.query(totalsQuery, [...params, ...itemParams]),
            pool.query(mainQuery, [...params, limit, offset])
        ]);

        const totalsResult = totalsRows[0];
        const totalCount = totalsResult.total_count || 0;

        const totals = {
            total_taxable: parseFloat(totalsResult.total_taxable || 0),
            total_discount: parseFloat(totalsResult.total_discount || 0),
            total_kfc: parseFloat(totalsResult.total_kfc || 0),
            grand_total: parseFloat(totalsResult.grand_total || 0),
            total_labour_codes: totalsResult.total_labour_codes || 0,
            total_paid_amount: parseFloat(totalsResult.total_paid_amount || 0),
            total_free_amount: parseFloat(totalsResult.total_free_amount || 0),
            total_expense_amount: parseFloat(totalsResult.total_expense_amount || 0)
        };

        let flattenedRows = [];
        if (rows.length > 0) {
            const invIds = rows.map(r => r.inv_id);
            const allItems = [];
            const chunkSize = 5000;
            for (let i = 0; i < invIds.length; i += chunkSize) {
                const chunk = invIds.slice(i, i + chunkSize);
                const [chunkItems] = await pool.query(
                    'SELECT * FROM tbl_invoice_labour_cost WHERE ic_inv_id IN (?)',
                    [chunk]
                );
                allItems.push(...chunkItems);
            }

            const itemsByInv = new Map();
            allItems.forEach(it => {
                if (!itemsByInv.has(it.ic_inv_id)) itemsByInv.set(it.ic_inv_id, []);
                itemsByInv.get(it.ic_inv_id).push(it);
            });

            for (let inv of rows) {
                let items = itemsByInv.get(inv.inv_id) || [];

                if (trimmedLabourCodes.length > 0) {
                    items = items.filter(it => trimmedLabourCodes.includes(String(it.lc_lab_code || '').trim()));
                }

                if (service_type && service_type !== 'ALL') {
                    if (service_type === 'Paid Service') {
                        items = items.filter(it => {
                            const t = (it.lc_type || '').trim().toLowerCase();
                            return t === 'paid service' || t === 'cash';
                        });
                    } else if (service_type === 'Free Service') {
                        items = items.filter(it => {
                            const t = (it.lc_type || '').trim().toLowerCase();
                            return t === 'free service' || t === 'free';
                        });
                    } else if (service_type === 'Expense') {
                        items = items.filter(it => (it.lc_type || '').trim().toLowerCase() === 'expense');
                    } else {
                        items = items.filter(it => (it.lc_type || '').trim() === service_type.trim());
                    }
                }

                if (items.length > 0) {
                    for (let it of items) {
                        const t = (it.lc_type || '').trim().toLowerCase();
                        const isFree = t === 'free service' || t === 'free';
                        const isExpense = t === 'expense';
                        const isPaid = !isFree && !isExpense;
                        flattenedRows.push({
                            ...inv,
                            labour_code: `${it.lc_lb_name}(${it.lc_lab_code})`,
                            inv_type: (it.lc_type || inv.inv_type || '').trim(),
                            inv_rate: it.lc_rate,
                            paid_service_amount: isPaid ? (it.lc_rate ?? '0') : '0',
                            free_service_amount: isFree ? (it.lc_rate ?? '0') : '0',
                            expense_service_amount: isExpense ? (it.lc_rate ?? '0') : '0',
                            inv_total: it.lc_amount,
                            inv_disc_total: it.lc_disc,
                            inv_taxtotal: it.lc_tax_amunt,
                            inv_cesstotal: it.lc_cess
                        });
                    }
                } else {
                    inv.labour_code = '';
                    inv.paid_service_amount = '0';
                    inv.free_service_amount = '0';
                    inv.expense_service_amount = '0';
                    flattenedRows.push(inv);
                }
            }
        }

        res.json({ data: flattenedRows, total: totalCount, totals, page: parseInt(page), pageSize: limit });
    } catch (err) {
        console.error('getJobCardStatement error:', err);
        res.status(500).json({ message: 'Server error', error: err.message });
    }
};

// Previous Labour Bills (with Pagination)
// exports.getPreviousLabourBills = async (req, res) => {
//     try {
//         const page = parseInt(req.query.page) || 1;
//         const pageSize = parseInt(req.query.pageSize) || 10;
//         const search = String(req.query.search || '').trim();
//         const branchId = req.query.branchId;
//         const offset = (page - 1) * pageSize;

//         let whereClause = "WHERE ((status = 0) OR (status = 1 AND (insurance_id IS NULL OR insurance_id = 0) AND inv_repair_typ != 'Accidental Repair')) AND ready_status = 0";
//         const params = [];

//         if (branchId) {
//             whereClause += " AND inv_branch = ?";
//             params.push(branchId);
//         }

//         if (search) {
//             whereClause += " AND (in_registr LIKE ? OR inv_cus LIKE ? OR inv_pho LIKE ? OR inv_no LIKE ? OR inv_job_card_no LIKE ?)";
//             const s = `%${search}%`;
//             params.push(s, s, s, s, s);
//         }

//         // Count total records
//         const [countResult] = await pool.query(`SELECT COUNT(*) as total FROM tbl_invoice_labour ${whereClause}`, params);
//         const total = countResult[0].total;

//         // Fetch paginated data (Deferred Join Optimization)
//         const [idRows] = await pool.query(
//             `SELECT inv_id FROM tbl_invoice_labour ${whereClause} ORDER BY inv_id DESC LIMIT ? OFFSET ?`,
//             [...params, pageSize, offset]
//         );

//         let rows = [];
//         if (idRows.length > 0) {
//             const ids = idRows.map(r => r.inv_id);
//             const [fullRows] = await pool.query(
//                 `SELECT tbl_invoice_labour.inv_id, tbl_invoice_labour.in_registr, tbl_invoice_labour.inv_cus, tbl_invoice_labour.inv_cus_addres, tbl_invoice_labour.inv_pho, tbl_invoice_labour.inv_branch, tbl_branch.branch_name, tbl_invoice_labour.inv_job_card_no, tbl_invoice_labour.inv_no, tbl_invoice_labour.inv_jcard_date, tbl_invoice_labour.inv_repair_typ, tbl_invoice_labour.inv_modl, tbl_invoice_labour.inv_total 
//                  FROM tbl_invoice_labour 
//                  LEFT JOIN tbl_branch ON tbl_invoice_labour.inv_branch = tbl_branch.b_id 
//                  WHERE tbl_invoice_labour.inv_id IN (?)
//                  ORDER BY tbl_invoice_labour.inv_id DESC`,
//                 [ids]
//             );
//             rows = fullRows;
//         }

//         res.json({ data: rows, total, page, pageSize });
//     } catch (err) {
//         console.log("getPreviousLabourBills error:", err);
//         res.status(500).json({ message: 'Server error', error: err.message });
//     }
// };
exports.getPreviousLabourBills = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const pageSize = parseInt(req.query.pageSize) || 10;
        const search = String(req.query.search || "").trim();
        const branchId = req.query.branchId || null;

        const [result] = await pool.query(
            "CALL getPreviousLabourBills(?,?,?,?)",
            [page, pageSize, search, branchId]
        );

        const total = result[0][0].total;
        const rows = result[1];

        res.json({
            data: rows,
            total,
            page,
            pageSize
        });

    } catch (err) {
        console.error("getPreviousLabourBills error:", err);
        res.status(500).json({
            message: "Server error",
            error: err.message
        });
    }
};

// Previous Insurance Bills (with Pagination) not SP
// exports.getPreviousInsuranceBills = async (req, res) => {
//     try {
//         const page = parseInt(req.query.page) || 1;
//         const pageSize = parseInt(req.query.pageSize) || 10;
//         const search = String(req.query.search || '').trim();
//         const branchId = req.query.branchId;
//         const offset = (page - 1) * pageSize;

//         let whereClause = "WHERE (status = 1 AND (insurance_id > 0 OR inv_repair_typ = 'Accidental Repair')) AND ready_status = 0";
//         const params = [];

//         if (branchId) {
//             whereClause += " AND inv_branch = ?";
//             params.push(branchId);
//         }

//         if (search) {
//             whereClause += " AND (in_registr LIKE ? OR inv_cus LIKE ? OR inv_pho LIKE ? OR inv_no LIKE ? OR inv_job_card_no LIKE ?)";
//             const s = `%${search}%`;
//             params.push(s, s, s, s, s);
//         }

//         // Count total records
//         const [countResult] = await pool.query(`SELECT COUNT(*) as total FROM tbl_invoice_labour ${whereClause}`, params);
//         const total = countResult[0].total;

//         // Fetch paginated data (Deferred Join Optimization)
//         const [idRows] = await pool.query(
//             `SELECT inv_id FROM tbl_invoice_labour ${whereClause} ORDER BY inv_id DESC LIMIT ? OFFSET ?`,
//             [...params, pageSize, offset]
//         );

//         let rows = [];
//         if (idRows.length > 0) {
//             const ids = idRows.map(r => r.inv_id);
//             const [fullRows] = await pool.query(
//                 `SELECT tbl_invoice_labour.inv_id, tbl_invoice_labour.in_registr, tbl_invoice_labour.inv_cus, tbl_invoice_labour.inv_cus_addres, tbl_invoice_labour.inv_pho, tbl_invoice_labour.inv_branch, tbl_branch.branch_name, tbl_invoice_labour.inv_job_card_no, tbl_invoice_labour.inv_no, tbl_invoice_labour.inv_jcard_date, tbl_invoice_labour.inv_repair_typ, tbl_invoice_labour.inv_modl, tbl_invoice_labour.inv_total 
//                  FROM tbl_invoice_labour 
//                  LEFT JOIN tbl_branch ON tbl_invoice_labour.inv_branch = tbl_branch.b_id 
//                  WHERE tbl_invoice_labour.inv_id IN (?)
//                  ORDER BY tbl_invoice_labour.inv_id DESC`,
//                 [ids]
//             );
//             rows = fullRows;
//         }

//         res.json({ data: rows, total, page, pageSize });
//     } catch (err) {
//         console.log("getPreviousInsuranceBills error:", err);
//         res.status(500).json({ message: 'Server error', error: err.message });
//     }
// };

// Previous Insurance Bills (with Pagination) SP
exports.getPreviousInsuranceBills = async (req, res) => {
    console.log("getPreviousInsuranceBillsSP req.query:", req.query);
    try {
        const page = parseInt(req.query.page) || 1;
        const pageSize = parseInt(req.query.pageSize) || 10;
        const search = String(req.query.search || '').trim();
        const branchId = req.query.branchId || null;
        const offset = (page - 1) * pageSize;

        // Call the Stored Procedure
        const [results] = await pool.query(
            'CALL sp_getPreviousInsuranceBills(?, ?, ?, ?)',
            [branchId, search, pageSize, offset]
        );

        // results[0] contains the total count from the first SELECT in the SP
        // results[1] contains the paginated rows from the second SELECT in the SP
        const total = results[0][0].total;
        const rows = results[1];

        res.json({ data: rows, total, page, pageSize });
    } catch (err) {
        console.log("getPreviousInsuranceBills error:", err);
        res.status(500).json({ message: 'Server error', error: err.message });
    }
};

// Filter options (branches, mechanics, advisors, insurance companies)
// exports.getFilterOptions = async (req, res) => {
//     try {
//         const [branches] = await pool.query('SELECT b_id, branch_name, branch_id FROM tbl_branch');
//         const [mechanics] = await pool.query("SELECT emp_id, e_first_name, e_code FROM tbl_employee WHERE (e_designation LIKE '%mechanic%' OR e_designation = 'Mechanic') AND status = 'Active'");
//         const [advisors] = await pool.query("SELECT emp_id, e_first_name, e_code FROM tbl_employee WHERE (e_designation LIKE '%advisor%' OR e_designation = 'Service Advisor') AND status = 'Active'");
//         const [insuranceCompanies] = await pool.query("SELECT com_id, icompany_name FROM tbl_insurance_company");

//         const repairTypes = [
//             "First free service", "Second free service", "Third free service",
//             "Paid service", "AMC service", "Accidental Repair",
//             "Other Repairs(within warranty)", "Other Repairs(outside warranty)"
//         ];

//         res.json({ branches, mechanics, advisors, insuranceCompanies, repairTypes });
//     } catch (err) {
//         console.log("getFilterOptions error:", err);
//         res.status(500).json({ message: 'Server error', error: err.message });
//     }
// };

// Filter options (SP)
exports.getFilterOptions = async (req, res) => {
    try {
        const [result] = await pool.query(
            'CALL getFilterOptions()'
        );

        res.json({
            branches: result[0],
            mechanics: result[1],
            advisors: result[2],
            insuranceCompanies: result[3],
            repairTypes: result[4].map(x => x.repair_type)
        });

    } catch (err) {
        console.log("getFilterOptions error:", err);

        res.status(500).json({
            message: 'Server error',
            error: err.message
        });
    }
};

