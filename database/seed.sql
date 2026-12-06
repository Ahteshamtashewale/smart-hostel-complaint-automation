-- ============================================================================
-- Smart Hostel Complaint Automation System — Sample Seed Data (PostgreSQL)
-- Note: Replace password_hash values before any production deployment.
-- ============================================================================

INSERT INTO hostel_blocks (code, name, warden_name, total_floors, total_rooms) VALUES
  ('A', 'A Block (North Wing)', 'Dr. Rajesh Kulkarni', 4, 120),
  ('B', 'B Block (East Wing)', 'Prof. Meera Deshmukh', 4, 120),
  ('C', 'C Block (West Wing)', 'Dr. Sanjay Verma', 3, 90),
  ('D', 'D Block (PG Residence)', 'Prof. Ananya Nair', 5, 150)
ON CONFLICT (code) DO NOTHING;

INSERT INTO rooms (block_id, room_number, floor, capacity)
SELECT id, '204', 2, 2 FROM hostel_blocks WHERE code = 'A'
ON CONFLICT DO NOTHING;

INSERT INTO rooms (block_id, room_number, floor, capacity)
SELECT id, '312', 3, 2 FROM hostel_blocks WHERE code = 'B'
ON CONFLICT DO NOTHING;

INSERT INTO rooms (block_id, room_number, floor, capacity)
SELECT id, '108', 1, 2 FROM hostel_blocks WHERE code = 'C'
ON CONFLICT DO NOTHING;

INSERT INTO complaint_categories (name, department, default_sla_hours, description) VALUES
  ('Electrical', 'Electrical Maintenance', 12, 'Lights, fans, sockets, circuit breakers, wiring'),
  ('Plumbing', 'Plumbing Maintenance', 24, 'Leaking taps, washbasin drains, pipes, flush systems'),
  ('Internet/WiFi', 'Network Administration', 12, 'Hostel WiFi access points, LAN ports, routers'),
  ('Cleaning', 'Housekeeping & Cleaning', 24, 'Corridor sanitation, room cleaning, waste disposal'),
  ('Food/Mess', 'Mess Management', 12, 'Dining hall hygiene, food quality, water coolers'),
  ('Room Maintenance', 'Civil & Room Maintenance', 48, 'Doors, locks, windows, ceiling seepage'),
  ('Furniture', 'Carpentry & Furniture', 48, 'Beds, study desks, chairs, cupboards'),
  ('Security', 'Campus Security', 2, 'Entry gates, CCTV cameras, ID access, emergencies'),
  ('Bathroom', 'Plumbing Maintenance', 12, 'Common washrooms, showers, geysers'),
  ('Water Supply', 'Water Works & Utilities', 6, 'Overhead tank supply, drinking RO filters'),
  ('Laundry', 'Facility Services', 48, 'Washing machines, dryers, outlets'),
  ('Other', 'General Hostel Administration', 48, 'Miscellaneous hostel facility issues')
ON CONFLICT (name) DO NOTHING;

-- Sample Users (bcrypt hashes correspond to demo setup; rotate via admin CLI)
INSERT INTO users (email, password_hash, full_name, role, phone) VALUES
  ('warden@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000001', 'Dr. Rajesh Kulkarni (Chief Warden)', 'ADMIN', '+91-9820000001'),
  ('electrical.staff@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000002', 'Ramesh Patil', 'STAFF', '+91-9820000002'),
  ('plumbing.staff@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000003', 'Suresh Jadhav', 'STAFF', '+91-9820000003'),
  ('network.staff@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000004', 'Vikram Sharma', 'STAFF', '+91-9820000004'),
  ('cleaning.staff@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000005', 'Kavita Pawar', 'STAFF', '+91-9820000005'),
  ('aarav.student@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000006', 'Aarav Kulkarni', 'STUDENT', '+91-9820000010'),
  ('riya.student@campus.edu', '$2b$10$demoPlaceholderHashChangeBeforeProduction0000000000007', 'Riya Deshpande', 'STUDENT', '+91-9820000011')
ON CONFLICT (email) DO NOTHING;

INSERT INTO staff (user_id, employee_code, department, specialty)
SELECT id, 'EMP-EL-01', 'Electrical Maintenance', 'Electrical' FROM users WHERE email = 'electrical.staff@campus.edu'
ON CONFLICT DO NOTHING;

INSERT INTO staff (user_id, employee_code, department, specialty)
SELECT id, 'EMP-PL-01', 'Plumbing Maintenance', 'Plumbing' FROM users WHERE email = 'plumbing.staff@campus.edu'
ON CONFLICT DO NOTHING;

INSERT INTO staff (user_id, employee_code, department, specialty)
SELECT id, 'EMP-NW-01', 'Network Administration', 'Internet/WiFi' FROM users WHERE email = 'network.staff@campus.edu'
ON CONFLICT DO NOTHING;

INSERT INTO staff (user_id, employee_code, department, specialty)
SELECT id, 'EMP-CL-01', 'Housekeeping & Cleaning', 'Cleaning' FROM users WHERE email = 'cleaning.staff@campus.edu'
ON CONFLICT DO NOTHING;

INSERT INTO students (user_id, student_roll_no, block_id, room_id, department, year_of_study)
SELECT u.id, 'CS2026014', b.id, r.id, 'Computer Science', 4
FROM users u
JOIN hostel_blocks b ON b.code = 'A'
JOIN rooms r ON r.block_id = b.id AND r.room_number = '204'
WHERE u.email = 'aarav.student@campus.edu'
ON CONFLICT DO NOTHING;

INSERT INTO students (user_id, student_roll_no, block_id, room_id, department, year_of_study)
SELECT u.id, 'EC2026089', b.id, r.id, 'Electronics', 3
FROM users u
JOIN hostel_blocks b ON b.code = 'B'
JOIN rooms r ON r.block_id = b.id AND r.room_number = '312'
WHERE u.email = 'riya.student@campus.edu'
ON CONFLICT DO NOTHING;

-- Sample Complaints matching LOW, MEDIUM, HIGH, CRITICAL tiers
INSERT INTO complaints (student_id, category_id, title, description, hostel_block, room_number, priority, status, assigned_to, ai_category, ai_reason, sla_deadline)
SELECT s.id, c.id, 'Tube light is not working in my room', 'Tube light is not working in my room above the study desk.', 'A Block (North Wing)', '204', 'LOW', 'ASSIGNED', st.id, 'Electrical', 'Non-hazardous room lighting fault (48h SLA).', NOW() + INTERVAL '48 hours'
FROM students s, complaint_categories c, staff st
WHERE s.student_roll_no = 'CS2026014' AND c.name = 'Electrical' AND st.employee_code = 'EMP-EL-01';

INSERT INTO complaints (student_id, category_id, title, description, hostel_block, room_number, priority, status, assigned_to, ai_category, ai_reason, sla_deadline)
SELECT s.id, c.id, 'Water is leaking continuously from bathroom pipe', 'Water is leaking continuously from the bathroom pipe beneath the washbasin.', 'B Block (East Wing)', '312', 'MEDIUM', 'IN_PROGRESS', st.id, 'Plumbing', 'Continuous bathroom water leakage requires prompt repair (24h SLA).', NOW() + INTERVAL '24 hours'
FROM students s, complaint_categories c, staff st
WHERE s.student_roll_no = 'EC2026089' AND c.name = 'Plumbing' AND st.employee_code = 'EMP-PL-01';

INSERT INTO complaints (student_id, category_id, title, description, hostel_block, room_number, priority, status, assigned_to, ai_category, ai_reason, sla_deadline)
SELECT s.id, c.id, 'WiFi is not working for the entire block', 'WiFi is not working for the entire A Block 2nd floor corridor.', 'A Block (North Wing)', '204', 'HIGH', 'IN_PROGRESS', st.id, 'Internet/WiFi', 'Block-wide network outage impacts multiple students (12h SLA).', NOW() + INTERVAL '12 hours'
FROM students s, complaint_categories c, staff st
WHERE s.student_roll_no = 'CS2026014' AND c.name = 'Internet/WiFi' AND st.employee_code = 'EMP-NW-01';

INSERT INTO complaints (student_id, category_id, title, description, hostel_block, room_number, priority, status, assigned_to, ai_category, ai_reason, sla_deadline)
SELECT s.id, c.id, 'Spark coming from electrical socket', 'There is a spark coming from the electrical socket next to my desk.', 'A Block (North Wing)', '204', 'CRITICAL', 'ASSIGNED', st.id, 'Electrical', 'Electrical sparking creates an immediate fire and safety risk (2h SLA).', NOW() + INTERVAL '2 hours'
FROM students s, complaint_categories c, staff st
WHERE s.student_roll_no = 'CS2026014' AND c.name = 'Electrical' AND st.employee_code = 'EMP-EL-01';
