-- Migration 000004: Seed authentic Jaipur reference data (cities, localities, amenities)

-- 1. Insert City Jaipur
INSERT INTO app.cities (id, name, slug, state)
VALUES ('00000000-0000-0000-0000-000000000001', 'Jaipur', 'jaipur', 'Rajasthan')
ON CONFLICT (slug) DO NOTHING;

-- 2. Insert Approved Jaipur Localities
INSERT INTO app.localities (city_id, name, slug, pincodes) VALUES
('00000000-0000-0000-0000-000000000001', 'Vaishali Nagar', 'vaishali-nagar', ARRAY['302021']),
('00000000-0000-0000-0000-000000000001', 'Mansarovar', 'mansarovar', ARRAY['302020']),
('00000000-0000-0000-0000-000000000001', 'Jagatpura', 'jagatpura', ARRAY['302017']),
('00000000-0000-0000-0000-000000000001', 'Civil Lines', 'civil-lines', ARRAY['302006']),
('00000000-0000-0000-0000-000000000001', 'C-Scheme', 'c-scheme', ARRAY['302001']),
('00000000-0000-0000-0000-000000000001', 'Malviya Nagar', 'malviya-nagar', ARRAY['302017']),
('00000000-0000-0000-0000-000000000001', 'Raja Park', 'raja-park', ARRAY['302004']),
('00000000-0000-0000-0000-000000000001', 'Tonk Road', 'tonk-road', ARRAY['302015', '302018']),
('00000000-0000-0000-0000-000000000001', 'Ajmer Road', 'ajmer-road', ARRAY['302006', '302019']),
('00000000-0000-0000-0000-000000000001', 'Gopalpura Bypass', 'gopalpura-bypass', ARRAY['302018', '302020']),
('00000000-0000-0000-0000-000000000001', 'Nirman Nagar', 'nirman-nagar', ARRAY['302019']),
('00000000-0000-0000-0000-000000000001', 'Shyam Nagar', 'shyam-nagar', ARRAY['302019']),
('00000000-0000-0000-0000-000000000001', 'Bani Park', 'bani-park', ARRAY['302016']),
('00000000-0000-0000-0000-000000000001', 'Bapu Nagar', 'bapu-nagar', ARRAY['302015']),
('00000000-0000-0000-0000-000000000001', 'Vidhyadhar Nagar', 'vidhyadhar-nagar', ARRAY['302039']),
('00000000-0000-0000-0000-000000000001', 'Chitrakoot', 'chitrakoot', ARRAY['302021']),
('00000000-0000-0000-0000-000000000001', 'Pratap Nagar', 'pratap-nagar', ARRAY['302033']),
('00000000-0000-0000-0000-000000000001', 'Durgapura', 'durgapura', ARRAY['302018']),
('00000000-0000-0000-0000-000000000001', 'Sanganer', 'sanganer', ARRAY['302029']),
('00000000-0000-0000-0000-000000000001', 'Jhotwara', 'jhotwara', ARRAY['302012'])
ON CONFLICT (city_id, slug) DO NOTHING;

-- 3. Insert Standard Amenities
INSERT INTO app.amenities (name, icon) VALUES
('Lift', 'lift'),
('Security guard', 'shield'),
('CCTV', 'camera'),
('Gated society', 'home'),
('Intercom', 'phone'),
('Fire safety', 'flame'),
('Visitor parking', 'parking'),
('Terrace access', 'sun'),
('Park', 'trees'),
('Gym', 'dumbbell'),
('RO plant', 'droplet'),
('Clubhouse', 'building'),
('Pets OK', 'dog'),
('Gas pipeline', 'flame'),
('Water tank', 'droplet'),
('Solar water heater', 'sun')
ON CONFLICT (name) DO NOTHING;
