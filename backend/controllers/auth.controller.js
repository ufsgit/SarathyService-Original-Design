const pool = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Unified Login
exports.login = async (req, res) => {
    console.log('login req.body:', req.body, 'req.query:', req.query, 'req.params:', req.params);
    try {
        const { username, password } = req.body;

        // Single unified query to check tbl_login
        const [rows] = await pool.query(
            `SELECT l.*, e.emp_id, e.e_first_name, e.e_branch, e.e_designation, e.status, b.b_id as branch_id, b.branch_name
             FROM tbl_login l
             LEFT JOIN tbl_employee e ON e.emp_login_id = l.login_id
             LEFT JOIN tbl_branch b ON (CAST(b.b_id AS CHAR) = TRIM(e.e_branch) OR LOWER(TRIM(b.branch_name)) = LOWER(TRIM(e.e_branch)))
             WHERE l.uname = ?`, [username]
        );

        if (rows.length === 0) {
            console.log("Invalid credentials");
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const user = rows[0];
        const isMatch = await bcrypt.compare(password, user.pwd);
        console.log("user.pwd", user.pwd, "password", password);

        if (!isMatch) {
            console.log("Invalid credentials isMatch");
            return res.status(401).json({ message: 'Invalid credentials' });
        }

        const role = user.role_des === 'admin' ? 'admin' : 'staff';

        if (role === 'staff' && user.status !== 'active' && user.status != 1) {
            console.log("Your account is inactive. Please contact the administrator.");
            return res.status(403).json({ message: 'Your account is inactive. Please contact the administrator.' });
        }

        const name = user.e_first_name || (role === 'admin' ? 'Admin' : 'Staff');

        const token = jwt.sign(
            { id: user.login_id, empId: user.emp_id, role, branchId: user.e_branch, name },
            process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN }
        );

        const userData = {
            id: user.login_id,
            username: user.uname,
            name,
            role,
            roleDes: user.role_des,
            status: user.status || 'active'
        };

        if (role === 'staff') {
            userData.empId = user.emp_id;
            userData.branchId = user.branch_id;
            userData.branchName = user.branch_name || user.e_branch;
            userData.designation = user.e_designation;
        }

        return res.json({
            message: 'Login successful',
            token,
            user: userData
        });

    } catch (err) {
        console.error('Login error:', err);
        res.status(500).json({ message: 'Server error' });
    }
};

// Change admin password
exports.changeAdminPassword = async (req, res) => {
    console.log('changeAdminPassword req.body:', req.body, 'req.query:', req.query, 'req.params:', req.params);
    try {
        const { oldPassword, newPassword } = req.body;
        const [rows] = await pool.query('SELECT * FROM tbl_login WHERE login_id = ? AND role = 1', [req.user.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Admin not found' });

        const isMatch = await bcrypt.compare(oldPassword, rows[0].pwd);
        if (!isMatch) return res.status(400).json({ message: 'Old password incorrect' });

        const hashed = await bcrypt.hash(newPassword, 10);
        await pool.query('UPDATE tbl_login SET pwd = ? WHERE login_id = ?', [hashed, req.user.id]);
        res.json({ message: 'Password changed' });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: 'Server error' });
    }
};

// Change staff password
exports.changeStaffPassword = async (req, res) => {
    console.log('changeStaffPassword req.body:', req.body, 'req.query:', req.query, 'req.params:', req.params);
    try {
        const { oldPassword, newPassword } = req.body;
        const [rows] = await pool.query('SELECT * FROM tbl_login WHERE login_id = ? AND role = 2', [req.user.id]);
        if (rows.length === 0) return res.status(404).json({ message: 'Staff not found' });

        const isMatch = await bcrypt.compare(oldPassword, rows[0].pwd);
        if (!isMatch) return res.status(400).json({ message: 'Old password incorrect' });

        const hashed = await bcrypt.hash(newPassword, 10);
        await pool.query('UPDATE tbl_login SET pwd = ? WHERE login_id = ?', [hashed, req.user.id]);
        res.json({ message: 'Password changed' });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: 'Server error' });
    }
};

// Get profile
exports.getProfile = async (req, res) => {
    console.log('getProfile req.body:', req.body, 'req.query:', req.query, 'req.params:', req.params);
    try {
        if (req.user.role === 'admin') {
            const [rows] = await pool.query('SELECT admin_id, admin_username, admin_name, admin_email FROM admin_info WHERE admin_id = ?', [req.user.id]);
            return res.json(rows[0]);
        }
        const [rows] = await pool.query(
            `SELECT ld.lg_id, ld.login_id, e.e_first_name, e.e_branch, b.b_id as branch_id, b.branch_name
             FROM login_details ld
             LEFT JOIN tbl_employee e ON e.emp_id = ld.emp_id
             LEFT JOIN tbl_branch b ON (CAST(b.b_id AS CHAR) = TRIM(e.e_branch) OR LOWER(TRIM(b.branch_name)) = LOWER(TRIM(e.e_branch)))
             WHERE ld.lg_id = ?`, [req.user.id]
        );
        res.json(rows[0]);
    } catch (err) {
        res.status(500).json({ message: 'Server error' });
    }
};
