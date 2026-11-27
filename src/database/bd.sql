--  BASE DE DATOS: SNACKS & MORE

CREATE DATABASE IF NOT EXISTS login CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE login;

-- USUARIOS Y ROLES
DROP TABLE IF EXISTS users;
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(100) NOT NULL UNIQUE,
  password VARCHAR(255) NOT NULL,
  role ENUM('administrador','cajero','cocina','rentas','cliente') NOT NULL DEFAULT 'cliente',
  active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Usuario admin por defecto (password: admin123)
INSERT INTO users (name, email, password, role) VALUES
('Administrador', 'admin@snacks.com', '$2b$08$m1Q/uO6JZ1t2QcxpxjzRcu7VTqXUuZaRpXcn5BUQ/vBnAVSmHtRwO', 'administrador');

-- RECETAS E INGREDIENTES
DROP TABLE IF EXISTS recipe_ingredients;
DROP TABLE IF EXISTS recipes;
DROP TABLE IF EXISTS ingredients;

CREATE TABLE ingredients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  type ENUM('fijo','movible','extra') NOT NULL DEFAULT 'movible',
  extra_cost DECIMAL(10,2) DEFAULT 0.00
);

CREATE TABLE recipes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  category ENUM('hamburguesa','pizza','alitas','bebida','frappe','postre') NOT NULL,
  style VARCHAR(100) NULL,
  base_price DECIMAL(10,2) NOT NULL,
  image VARCHAR(255) NULL,
  season ENUM('todo_año','dia_muertos','navidad') DEFAULT 'todo_año',
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE recipe_ingredients (
  recipe_id INT NOT NULL,
  ingredient_id INT NOT NULL,
  is_fixed TINYINT(1) DEFAULT 0,
  PRIMARY KEY (recipe_id, ingredient_id),
  FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
);

CREATE TABLE tables_restaurant (
  id INT AUTO_INCREMENT PRIMARY KEY,
  number INT NOT NULL UNIQUE,
  capacity INT DEFAULT 4,
  active TINYINT(1) DEFAULT 1
);

-- COMANDAS Y COCINA
DROP TABLE IF EXISTS order_item_ingredients;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;

CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  ticket_number VARCHAR(30) NOT NULL UNIQUE,
  customer_name VARCHAR(100),
  table_id INT NULL,
  takeaway TINYINT(1) DEFAULT 0,
  status ENUM('pendiente','preparando','lista','entregada','cancelada') DEFAULT 'pendiente',
  total DECIMAL(10,2) DEFAULT 0,
  cashier_id INT,
  cash_register_id INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (table_id) REFERENCES tables_restaurant(id),
  FOREIGN KEY (cashier_id) REFERENCES users(id)
);

CREATE TABLE order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  recipe_id INT NOT NULL,
  quantity INT DEFAULT 1,
  unit_price DECIMAL(10,2) NOT NULL,
  notes TEXT,
  status ENUM('pendiente','listo','entregado') DEFAULT 'pendiente',
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (recipe_id) REFERENCES recipes(id)
);

CREATE TABLE order_item_ingredients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_item_id INT NOT NULL,
  ingredient_id INT NOT NULL,
  action ENUM('add','remove') NOT NULL,
  extra_cost DECIMAL(10,2) DEFAULT 0,
  FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
  FOREIGN KEY (ingredient_id) REFERENCES ingredients(id)
);

-- SPRINT 5: EVENTOS
DROP TABLE IF EXISTS event_bookings;
DROP TABLE IF EXISTS event_rooms;

CREATE TABLE event_rooms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  size ENUM('chico','mediano','grande') NOT NULL,
  capacity INT NOT NULL,
  price DECIMAL(10,2) NOT NULL
);

CREATE TABLE event_bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  room_id INT NOT NULL,
  event_date DATE NOT NULL,
  responsible_name VARCHAR(100) NOT NULL,
  responsible_ine VARCHAR(50),
  responsible_birthdate DATE,
  responsible_phone VARCHAR(20),
  responsible_address VARCHAR(255),
  responsible_signature LONGTEXT,
  includes_food TINYINT(1) DEFAULT 0,
  guest_count INT,
  bouncy_count INT DEFAULT 0,
  speaker TINYINT(1) DEFAULT 0,
  total DECIMAL(10,2),
  deposit DECIMAL(10,2),
  status ENUM('apartado','pagado','finalizado','cancelado') DEFAULT 'apartado',
  FOREIGN KEY (room_id) REFERENCES event_rooms(id)
);

-- BRINCOLINES
DROP TABLE IF EXISTS bouncy_rentals;
DROP TABLE IF EXISTS bouncy_castles;

CREATE TABLE bouncy_castles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  image VARCHAR(255),
  price DECIMAL(10,2) NOT NULL,
  status ENUM('disponible','rentado','mantenimiento','baja') DEFAULT 'disponible'
);

CREATE TABLE bouncy_rentals (
  id INT AUTO_INCREMENT PRIMARY KEY,
  castle_id INT NOT NULL,
  customer_name VARCHAR(100) NOT NULL,
  address VARCHAR(255) NOT NULL,
  phone VARCHAR(20),
  rental_date DATE NOT NULL,
  return_date DATE NOT NULL,
  total DECIMAL(10,2),
  deposit DECIMAL(10,2),
  status ENUM('apartado','instalado','recogido','con_daños','cancelado') DEFAULT 'apartado',
  FOREIGN KEY (castle_id) REFERENCES bouncy_castles(id)
);

-- CAJAS Y PAGOS 
DROP TABLE IF EXISTS payments;
DROP TABLE IF EXISTS cash_registers;

CREATE TABLE cash_registers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  module ENUM('snacks','eventos','brincolines') NOT NULL,
  active TINYINT(1) DEFAULT 1
);

CREATE TABLE payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NULL,
  booking_id INT NULL,
  rental_id INT NULL,
  cash_register_id INT NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  method ENUM('efectivo','tarjeta','transferencia') NOT NULL,
  type ENUM('pago','devolucion','cuota') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cash_register_id) REFERENCES cash_registers(id)
);

-- Insertar mesas iniciales (15 mesas)
INSERT INTO tables_restaurant (number, capacity) VALUES
(1,4),(2,4),(3,4),(4,4),(5,4),(6,4),(7,4),(8,4),
(9,6),(10,6),(11,6),(12,6),(13,8),(14,8),(15,8);

-- Insertar cajas por servicio
INSERT INTO cash_registers (name, module) VALUES
('Caja Snacks', 'snacks'),
('Caja Eventos', 'eventos'),
('Caja Brincolines', 'brincolines');

-- Insertar salones
INSERT INTO event_rooms (name, size, capacity, price) VALUES
('Salón Chico', 'chico', 30, 1500.00),
('Salón Mediano', 'mediano', 60, 2800.00),
('Salón Grande', 'grande', 100, 4500.00);