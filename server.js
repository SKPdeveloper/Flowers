const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const sqlite3 = require('sqlite3').verbose();
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');


const app = express();


const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "http://localhost:3000",
        methods: ["GET", "POST"]
    }
});

// Налаштування middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));
app.use(express.static(path.join(__dirname, 'public')));

// Додайте правильні заголовки MIME типів
app.get('*.css', function (req, res, next) {
    res.set('Content-Type', 'text/css');
    next();
});

app.get('*.js', function (req, res, next) {
    res.set('Content-Type', 'application/javascript');
    next();
});


// Створення та налаштування бази даних SQLite
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) {
        console.error('Помилка підключення до бази даних:', err);
    } else {
        console.log('Підключено до бази даних SQLite');
        initDatabase();
    }
});

// Ініціалізація бази даних
function initDatabase() {
    db.serialize(() => {
        // Таблиця користувачів
        db.run(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'client',
      phone TEXT,
      address TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

        // Таблиця категорій
        db.run(`CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      image TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

        // Таблиця товарів
        db.run(`CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      price REAL NOT NULL,
      image TEXT,
      category_id INTEGER,
      in_stock BOOLEAN DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES categories (id)
    )`);

        // Таблиця замовлень
        db.run(`CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      total_price REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      payment_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id)
    )`);

        // Таблиця товарів у замовленні
        db.run(`CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER,
      product_id INTEGER,
      quantity INTEGER DEFAULT 1,
      price REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders (id),
      FOREIGN KEY (product_id) REFERENCES products (id)
    )`);

        // Таблиця історії переглядів
        db.run(`CREATE TABLE IF NOT EXISTS view_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      product_id INTEGER,
      viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users (id),
      FOREIGN KEY (product_id) REFERENCES products (id)
    )`);

        // Таблиця повідомлень чату
        db.run(`CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender_id INTEGER,
      receiver_id INTEGER,
      content TEXT,
      read BOOLEAN DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sender_id) REFERENCES users (id),
      FOREIGN KEY (receiver_id) REFERENCES users (id)
    )`);

        console.log('База даних ініціалізована успішно');
    });
}

// Middleware для аутентифікації
const auth = (req, res, next) => {
    const token = req.header('Authorization')?.replace('Bearer ', '');

    if (!token) {
        return res.status(401).json({ message: 'Необхідна аутентифікація' });
    }

    try {
        const decoded = jwt.verify(token, 'secretkey');
        req.user = decoded;

        // ВАЖЛИВО: дозволити всім авторизованим користувачам
        next();
    } catch (error) {
        res.status(401).json({ message: 'Недійсний токен' });
    }
};

// Middleware для перевірки ролі
const checkRole = (roles) => {
    return (req, res, next) => {
        if (!roles.includes(req.user.role)) {
            return res.status(403).json({ message: 'Доступ заборонено' });
        }
        next();
    };
};

// Ендпоінти для користувачів
app.post('/api/register', async (req, res) => {
    try {
        const { name, email, password, role = 'client' } = req.body;

        // Перевірка, чи існує користувач
        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (user) {
                return res.status(400).json({ message: 'Користувач з такою електронною поштою вже існує' });
            }

            // Хешування пароля
            const hashedPassword = await bcrypt.hash(password, 10);

            // Створення нового користувача
            db.run(
                'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
                [name, email, hashedPassword, role],
                function (err) {
                    if (err) {
                        return res.status(500).json({ message: 'Помилка сервера' });
                    }

                    const userId = this.lastID;

                    // Генерація JWT токена
                    const token = jwt.sign({ id: userId, role }, 'secretkey', { expiresIn: '1d' });

                    res.status(201).json({
                        token,
                        user: { id: userId, name, email, role }
                    });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ message: 'Помилка сервера' });
    }
});

app.post('/api/login', (req, res) => {
    try {
        const { email, password } = req.body;

        // Пошук користувача за email
        db.get('SELECT * FROM users WHERE email = ?', [email], async (err, user) => {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (!user) {
                return res.status(400).json({ message: 'Невірна електронна пошта або пароль' });
            }

            // Перевірка пароля
            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(400).json({ message: 'Невірна електронна пошта або пароль' });
            }

            // Генерація JWT токена
            const token = jwt.sign({ id: user.id, role: user.role }, 'secretkey', { expiresIn: '1d' });

            res.json({
                token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role }
            });
        });
    } catch (error) {
        res.status(500).json({ message: 'Помилка сервера' });
    }
});

app.get('/api/me', auth, (req, res) => {
    db.get('SELECT id, name, email, role, phone, address FROM users WHERE id = ?', [req.user.id], (err, user) => {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        if (!user) {
            return res.status(404).json({ message: 'Користувача не знайдено' });
        }

        res.json(user);
    });
});

app.put('/api/users/profile', auth, async (req, res) => {
    try {
        const { name, phone, address, password } = req.body;
        let updates = [];
        let params = [];

        if (name) {
            updates.push('name = ?');
            params.push(name);
        }

        if (phone) {
            updates.push('phone = ?');
            params.push(phone);
        }

        if (address) {
            updates.push('address = ?');
            params.push(address);
        }

        if (password) {
            updates.push('password = ?');
            params.push(await bcrypt.hash(password, 10));
        }

        if (updates.length === 0) {
            return res.status(400).json({ message: 'Немає даних для оновлення' });
        }

        params.push(req.user.id);

        db.run(
            `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
            params,
            function (err) {
                if (err) {
                    return res.status(500).json({ message: 'Помилка сервера' });
                }

                if (this.changes === 0) {
                    return res.status(404).json({ message: 'Користувача не знайдено' });
                }

                res.json({ message: 'Профіль оновлено успішно' });
            }
        );
    } catch (error) {
        res.status(500).json({ message: 'Помилка сервера' });
    }
});

// Ендпоінти для категорій
app.get('/api/categories', (req, res) => {
    db.all('SELECT * FROM categories', (err, categories) => {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        res.json(categories);
    });
});

app.post('/api/categories', auth, checkRole(['manager']), (req, res) => {
    const { name, description, image } = req.body;

    db.run(
        'INSERT INTO categories (name, description, image) VALUES (?, ?, ?)',
        [name, description, image],
        function (err) {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            db.get('SELECT * FROM categories WHERE id = ?', [this.lastID], (err, category) => {
                if (err) {
                    return res.status(500).json({ message: 'Помилка сервера' });
                }

                res.status(201).json(category);
            });
        }
    );
});

app.put('/api/categories/:id', auth, checkRole(['manager']), (req, res) => {
    const { name, description, image } = req.body;
    const categoryId = req.params.id;

    db.run(
        'UPDATE categories SET name = ?, description = ?, image = ? WHERE id = ?',
        [name, description, image, categoryId],
        function (err) {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (this.changes === 0) {
                return res.status(404).json({ message: 'Категорію не знайдено' });
            }

            db.get('SELECT * FROM categories WHERE id = ?', [categoryId], (err, category) => {
                if (err) {
                    return res.status(500).json({ message: 'Помилка сервера' });
                }

                res.json(category);
            });
        }
    );
});

app.delete('/api/categories/:id', auth, checkRole(['manager']), (req, res) => {
    const categoryId = req.params.id;

    db.run('DELETE FROM categories WHERE id = ?', [categoryId], function (err) {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        if (this.changes === 0) {
            return res.status(404).json({ message: 'Категорію не знайдено' });
        }

        res.json({ message: 'Категорію видалено успішно' });
    });
});

// Ендпоінти для товарів
app.get('/api/products', (req, res) => {
    const { category, search, sort } = req.query;

    let query = 'SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id';
    let params = [];

    if (category) {
        query += ' WHERE p.category_id = ?';
        params.push(category);
    }

    if (search) {
        query += category ? ' AND' : ' WHERE';
        query += ' (p.name LIKE ? OR p.description LIKE ?)';
        params.push(`%${search}%`, `%${search}%`);
    }

    if (sort) {
        switch (sort) {
            case 'price_asc':
                query += ' ORDER BY p.price ASC';
                break;
            case 'price_desc':
                query += ' ORDER BY p.price DESC';
                break;
            case 'name_asc':
                query += ' ORDER BY p.name ASC';
                break;
            case 'name_desc':
                query += ' ORDER BY p.name DESC';
                break;
            case 'newest':
                query += ' ORDER BY p.created_at DESC';
                break;
            default:
                query += ' ORDER BY p.created_at DESC';
        }
    } else {
        query += ' ORDER BY p.created_at DESC';
    }

    db.all(query, params, (err, products) => {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        res.json(products);
    });
});

app.get('/api/products/:id',  (req, res) => {
    const productId = req.params.id;

    db.get(
        'SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?',
        [productId],
        (err, product) => {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (!product) {
                return res.status(404).json({ message: 'Товар не знайдено' });
            }

            // Зберігаємо історію перегляду для аутентифікованого користувача
            if (req.user && req.user.id && req.user.role === 'client') {
                db.run(
                    'INSERT INTO view_history (user_id, product_id) VALUES (?, ?)',
                    [req.user.id, productId],
                    (err) => {
                        if (err) {
                            console.error('Помилка при збереженні історії перегляду:', err);
                        }
                    }
                );
            }

            res.json(product);
        }
    );
});

app.post('/api/products', auth, checkRole(['manager']), (req, res) => {
    const { name, description, price, image, category_id, in_stock } = req.body;

    db.run(
        'INSERT INTO products (name, description, price, image, category_id, in_stock) VALUES (?, ?, ?, ?, ?, ?)',
        [name, description, price, image, category_id, in_stock ? 1 : 0],
        function (err) {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            db.get('SELECT * FROM products WHERE id = ?', [this.lastID], (err, product) => {
                if (err) {
                    return res.status(500).json({ message: 'Помилка сервера' });
                }

                res.status(201).json(product);
            });
        }
    );
});

app.put('/api/products/:id', auth, checkRole(['manager']), (req, res) => {
    const { name, description, price, image, category_id, in_stock } = req.body;
    const productId = req.params.id;

    db.run(
        'UPDATE products SET name = ?, description = ?, price = ?, image = ?, category_id = ?, in_stock = ? WHERE id = ?',
        [name, description, price, image, category_id, in_stock ? 1 : 0, productId],
        function (err) {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (this.changes === 0) {
                return res.status(404).json({ message: 'Товар не знайдено' });
            }

            db.get('SELECT * FROM products WHERE id = ?', [productId], (err, product) => {
                if (err) {
                    return res.status(500).json({ message: 'Помилка сервера' });
                }

                res.json(product);
            });
        }
    );
});

app.delete('/api/products/:id', auth, checkRole(['manager']), (req, res) => {
    const productId = req.params.id;

    db.run('DELETE FROM products WHERE id = ?', [productId], function (err) {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        if (this.changes === 0) {
            return res.status(404).json({ message: 'Товар не знайдено' });
        }

        res.json({ message: 'Товар видалено успішно' });
    });
});

// Ендпоінти для замовлень
app.post('/api/orders', auth, checkRole(['client']), (req, res) => {
    const { products, total_price } = req.body;

    if (!products || !Array.isArray(products) || products.length === 0) {
        return res.status(400).json({ message: 'Потрібно вказати товари для замовлення' });
    }

    // Симуляція ID оплати
    const payment_id = 'payment_' + Date.now() + '_' + Math.floor(Math.random() * 1000);

    db.run(
        'INSERT INTO orders (user_id, total_price, payment_id, status) VALUES (?, ?, ?, ?)',
        [req.user.id, total_price, payment_id, 'pending'],
        function (err) {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            const orderId = this.lastID;

            // Додаємо товари до замовлення
            const insertItem = (index) => {
                if (index >= products.length) {
                    // Всі товари додані успішно
                    return db.get('SELECT * FROM orders WHERE id = ?', [orderId], (err, order) => {
                        if (err) {
                            return res.status(500).json({ message: 'Помилка сервера' });
                        }

                        res.status(201).json({
                            order,
                            payment_id,
                            message: 'Замовлення створено успішно. Використовуйте payment_id для оплати.'
                        });
                    });
                }

                const item = products[index];

                db.run(
                    'INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)',
                    [orderId, item.product_id, item.quantity, item.price],
                    (err) => {
                        if (err) {
                            return res.status(500).json({ message: 'Помилка сервера' });
                        }

                        insertItem(index + 1);
                    }
                );
            };

            insertItem(0);
        }
    );
});

app.post('/api/payments/simulate', auth, (req, res) => {
    const { payment_id, order_id } = req.body;

    if (!payment_id || !order_id) {
        return res.status(400).json({ message: 'Необхідні payment_id та order_id' });
    }

    // Симуляція оплати
    setTimeout(() => {
        db.run(
            'UPDATE orders SET status = ? WHERE id = ? AND payment_id = ?',
            ['paid', order_id, payment_id],
            function (err) {
                if (err) {
                    return res.status(500).json({ message: 'Помилка сервера' });
                }

                if (this.changes === 0) {
                    return res.status(404).json({ message: 'Замовлення не знайдено' });
                }

                res.json({
                    success: true,
                    message: 'Оплата пройшла успішно',
                    transaction_id: 'txn_' + Date.now()
                });
            }
        );
    }, 1000); // 1 секунда затримки для імітації процесу оплати
});
app.post('/api/products/:id/view', auth, (req, res) => {
    if (req.user.role === 'client') {
        db.run(
            'INSERT INTO view_history (user_id, product_id) VALUES (?, ?)',
            [req.user.id, req.params.id],
            (err) => {
                if (err) {
                    console.error('Помилка при збереженні історії перегляду:', err);
                }
                res.status(200).json({ success: true });
            }
        );
    } else {
        res.status(200).json({ success: true });
    }
});

app.get('/api/products/:id', (req, res) => {
    const productId = req.params.id;

    db.get(
        'SELECT p.*, c.name as category_name FROM products p LEFT JOIN categories c ON p.category_id = c.id WHERE p.id = ?',
        [productId],
        (err, product) => {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (!product) {
                return res.status(404).json({ message: 'Товар не знайдено' });
            }

            res.json(product);
        }
    );
});
// Ендпоінти для отримання користувачів для чату
app.get('/api/chat/users', auth, (req, res) => {
    // Визначаємо запит в залежності від ролі користувача
    let query, params;

    if (req.user.role === 'client') {
        // Клієнт бачить тільки менеджерів
        query = 'SELECT id, name, email, role FROM users WHERE role = "manager"';
        params = [];
    } else if (req.user.role === 'manager') {
        // Менеджер бачить тільки клієнтів
        query = 'SELECT id, name, email, role FROM users WHERE role = "client"';
        params = [];
    } else {
        // Інші користувачі бачать всіх, крім себе
        query = 'SELECT id, name, email, role FROM users WHERE id != ?';
        params = [req.user.id];
    }

    db.all(query, params, (err, users) => {
        if (err) {
            console.error('Помилка при отриманні користувачів для чату:', err);
            return res.status(500).json({ message: 'Помилка сервера' });
        }
        res.json(users);
    });
});


app.get('/api/orders', auth, (req, res) => {
    let query, params;

    if (req.user.role === 'manager') {
        // Менеджер бачить всі замовлення
        query = `
      SELECT o.*, u.name as user_name, u.email as user_email
      FROM orders o
      JOIN users u ON o.user_id = u.id
      ORDER BY o.created_at DESC
    `;
        params = [];
    } else {
        // Клієнт бачить лише свої замовлення
        query = `
      SELECT o.*
      FROM orders o
      WHERE o.user_id = ?
      ORDER BY o.created_at DESC
    `;
        params = [req.user.id];
    }

    db.all(query, params, (err, orders) => {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        // Для кожного замовлення отримуємо його товари
        const getOrderItems = (index) => {
            if (index >= orders.length) {
                return res.json(orders);
            }

            const order = orders[index];

            db.all(
                `SELECT oi.*, p.name, p.image 
         FROM order_items oi 
         JOIN products p ON oi.product_id = p.id 
         WHERE oi.order_id = ?`,
                [order.id],
                (err, items) => {
                    if (err) {
                        return res.status(500).json({ message: 'Помилка сервера' });
                    }

                    order.items = items;
                    getOrderItems(index + 1);
                }
            );
        };

        getOrderItems(0);
    });
});

app.put('/api/orders/:id/status', auth, checkRole(['manager']), (req, res) => {
    const { status } = req.body;
    const orderId = req.params.id;

    if (!['pending', 'paid', 'shipped', 'delivered', 'cancelled'].includes(status)) {
        return res.status(400).json({ message: 'Недійсний статус замовлення' });
    }

    db.run(
        'UPDATE orders SET status = ? WHERE id = ?',
        [status, orderId],
        function (err) {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            if (this.changes === 0) {
                return res.status(404).json({ message: 'Замовлення не знайдено' });
            }

            res.json({ message: 'Статус замовлення оновлено успішно' });
        }
    );
});

// Ендпоінти для історії переглядів
app.get('/api/view-history', auth, checkRole(['client']), (req, res) => {
    db.all(
        `SELECT vh.*, p.name, p.price, p.image, c.name as category_name
     FROM view_history vh
     JOIN products p ON vh.product_id = p.id
     LEFT JOIN categories c ON p.category_id = c.id
     WHERE vh.user_id = ?
     ORDER BY vh.viewed_at DESC`,
        [req.user.id],
        (err, history) => {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            res.json(history);
        }
    );
});
app.get('/api/chatusers', auth, (req, res) => {
    // Визначаємо SQL-запит відповідно до ролі користувача
    let query, params;

    if (req.user.role === 'client') {
        // Клієнти бачать тільки менеджерів
        query = 'SELECT id, name, email, role FROM users WHERE role = ?';
        params = ['manager'];
    } else if (req.user.role === 'manager') {
        // Менеджери бачать тільки клієнтів
        query = 'SELECT id, name, email, role FROM users WHERE role = ?';
        params = ['client'];
    } else {
        // Інші ролі бачать всіх, крім себе
        query = 'SELECT id, name, email, role FROM users WHERE id != ?';
        params = [req.user.id];
    }

    // Додаємо логування для відстеження
    console.log('Chat Users API викликаний користувачем:', req.user.id, 'з роллю:', req.user.role);
    console.log('SQL запит:', query, 'параметри:', params);

    // Виконуємо запит до бази даних
    db.all(query, params, (err, users) => {
        if (err) {
            console.error('Помилка при отриманні користувачів для чату:', err);
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        console.log('Знайдено користувачів для чату:', users.length);
        res.json(users);
    });
});

app.get('/api/categories/:id', (req, res) => {
    const categoryId = req.params.id;

    db.get('SELECT * FROM categories WHERE id = ?', [categoryId], (err, category) => {
        if (err) {
            console.error('Помилка при отриманні категорії:', err);
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        if (!category) {
            return res.status(404).json({ message: 'Категорію не знайдено' });
        }

        res.json(category);
    });
});

// Ендпоінти для управління користувачами (для менеджера)
app.get('/api/users', auth, checkRole(['manager']), (req, res) => {
    db.all(
        'SELECT id, name, email, role, phone, address, created_at FROM users WHERE role = "client"',
        (err, users) => {
            if (err) {
                return res.status(500).json({ message: 'Помилка сервера' });
            }

            res.json(users);
        }
    );
});

app.delete('/api/users/:id', auth, checkRole(['manager']), (req, res) => {
    const userId = req.params.id;

    db.run('DELETE FROM users WHERE id = ? AND role = "client"', [userId], function (err) {
        if (err) {
            return res.status(500).json({ message: 'Помилка сервера' });
        }

        if (this.changes === 0) {
            return res.status(404).json({ message: 'Користувача не знайдено або ви не можете видалити цього користувача' });
        }

        res.json({ message: 'Користувача видалено успішно' });
    });
});

// Налаштування сокетів для чату
io.on('connection', (socket) => {
    console.log('Користувач підключився до чату:', socket.id);

    // Аутентифікація користувача через сокет
    socket.on('authenticate', (token) => {
        try {
            const decoded = jwt.verify(token, 'secretkey');
            socket.userId = decoded.id;
            socket.userRole = decoded.role;

            // Підключення до кімнати для цього користувача
            socket.join(`user_${decoded.id}`);
            console.log(`Користувач ${decoded.id} автентифікований`);

            // Отримання непрочитаних повідомлень
            if (decoded.role === 'client') {
                // Клієнт отримує повідомлення від всіх менеджерів
                db.all(
                    `SELECT m.*, u.name as sender_name
           FROM messages m
           JOIN users u ON m.sender_id = u.id
           WHERE m.receiver_id = ? AND m.read = 0`,
                    [decoded.id],
                    (err, messages) => {
                        if (err) {
                            return console.error('Помилка при отриманні повідомлень:', err);
                        }

                        if (messages.length > 0) {
                            socket.emit('unread_messages', messages);
                        }
                    }
                );
            } else if (decoded.role === 'manager') {
                // Менеджер отримує повідомлення від всіх клієнтів
                db.all(
                    `SELECT m.*, u.name as sender_name
           FROM messages m
           JOIN users u ON m.sender_id = u.id
           WHERE m.receiver_id = ? AND m.read = 0`,
                    [decoded.id],
                    (err, messages) => {
                        if (err) {
                            return console.error('Помилка при отриманні повідомлень:', err);
                        }

                        if (messages.length > 0) {
                            socket.emit('unread_messages', messages);
                        }
                    }
                );
            }
        } catch (error) {
            console.error('Помилка аутентифікації сокета:', error);
        }
    });

    // Отримання історії чату
    socket.on('get_chat_history', ({ receiver_id }) => {
        if (!socket.userId) {
            return socket.emit('error', { message: 'Необхідна аутентифікація' });
        }

        db.all(
            `SELECT m.*, u.name as sender_name
       FROM messages m
       JOIN users u ON m.sender_id = u.id
       WHERE (m.sender_id = ? AND m.receiver_id = ?) OR (m.sender_id = ? AND m.receiver_id = ?)
       ORDER BY m.created_at ASC`,
            [socket.userId, receiver_id, receiver_id, socket.userId],
            (err, messages) => {
                if (err) {
                    return socket.emit('error', { message: 'Помилка сервера' });
                }

                socket.emit('chat_history', messages);

                // Позначаємо повідомлення як прочитані
                db.run(
                    'UPDATE messages SET read = 1 WHERE sender_id = ? AND receiver_id = ? AND read = 0',
                    [receiver_id, socket.userId],
                    (err) => {
                        if (err) {
                            console.error('Помилка при оновленні статусу повідомлень:', err);
                        }
                    });
            }
        );
    });

    // Надсилання нового повідомлення
    socket.on('send_message', ({ receiver_id, content }) => {
        if (!socket.userId) {
            return socket.emit('error', { message: 'Необхідна аутентифікація' });
        }

        // Перевірка вхідних даних
        if (!receiver_id || !content) {
            return socket.emit('error', { message: 'Необхідні receiver_id та content' });
        }

        // Перевірка, щоб клієнт писав тільки менеджерам і навпаки
        db.get('SELECT role FROM users WHERE id = ?', [receiver_id], (err, user) => {
            if (err || !user) {
                return socket.emit('error', { message: 'Одержувача не знайдено' });
            }

            // Клієнт може писати тільки менеджерам
            if (socket.userRole === 'client' && user.role !== 'manager') {
                return socket.emit('error', { message: 'Ви можете писати повідомлення тільки менеджерам' });
            }

            // Менеджер може писати тільки клієнтам
            if (socket.userRole === 'manager' && user.role !== 'client') {
                return socket.emit('error', { message: 'Ви можете писати повідомлення тільки клієнтам' });
            }

            // Зберігаємо повідомлення
            db.run(
                'INSERT INTO messages (sender_id, receiver_id, content) VALUES (?, ?, ?)',
                [socket.userId, receiver_id, content],
                function (err) {
                    if (err) {
                        return socket.emit('error', { message: 'Помилка сервера' });
                    }

                    const messageId = this.lastID;

                    // Отримуємо ім'я відправника
                    db.get('SELECT name FROM users WHERE id = ?', [socket.userId], (err, sender) => {
                        if (err) {
                            return socket.emit('error', { message: 'Помилка сервера' });
                        }

                        const message = {
                            id: messageId,
                            sender_id: socket.userId,
                            receiver_id,
                            content,
                            read: 0,
                            created_at: new Date().toISOString(),
                            sender_name: sender.name
                        };

                        // Надсилаємо повідомлення обом сторонам
                        socket.emit('message', message);
                        io.to(`user_${receiver_id}`).emit('message', message);
                    });
                }
            );
        });
    });

    // Позначення повідомлень як прочитаних
    socket.on('mark_read', ({ message_ids }) => {
        if (!socket.userId || !Array.isArray(message_ids) || message_ids.length === 0) {
            return;
        }

        const placeholders = message_ids.map(() => '?').join(',');

        db.run(
            `UPDATE messages SET read = 1 WHERE id IN (${placeholders}) AND receiver_id = ?`,
            [...message_ids, socket.userId],
            (err) => {
                if (err) {
                    console.error('Помилка при позначенні повідомлень як прочитаних:', err);
                }
            }
        );
    });

    socket.on('disconnect', () => {
        console.log('Користувач відключився від чату:', socket.id);
    });
});

// Запуск сервера
const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
    console.log(`Сервер запущено на порту ${PORT}`);
});