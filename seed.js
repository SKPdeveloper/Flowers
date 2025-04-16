// seed-database.js - Скрипт для заповнення бази даних тестовими даними

const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const path = require('path');

// Відкриваємо з'єднання з базою даних
const db = new sqlite3.Database('./database.db', (err) => {
    if (err) {
        console.error('Помилка підключення до бази даних:', err);
        process.exit(1);
    }
    console.log('Підключено до бази даних SQLite для заповнення тестовими даними');
});

// Функція для хешування паролів
async function hashPassword(password) {
    return await bcrypt.hash(password, 10);
}

// Основна функція для заповнення БД
async function seedDatabase() {
    try {
        console.log('Початок заповнення бази даних...');

        // Очищаємо таблиці перед заповненням
        await clearTables();

        // Заповнюємо таблиці даними
        await seedUsers();
        await seedCategories();
        await seedProducts();
        await seedMessages();

        console.log('База даних успішно заповнена тестовими даними!');
        process.exit(0);
    } catch (error) {
        console.error('Помилка при заповненні бази даних:', error);
        process.exit(1);
    }
}

// Функція для очищення таблиць
function clearTables() {
    return new Promise((resolve, reject) => {
        const tables = [
            'messages',
            'view_history',
            'order_items',
            'orders',
            'products',
            'categories',
            'users'
        ];

        // Відключаємо перевірку зовнішніх ключів
        db.run('PRAGMA foreign_keys = OFF', (err) => {
            if (err) return reject(err);

            // Починаємо транзакцію
            db.run('BEGIN TRANSACTION', (err) => {
                if (err) return reject(err);

                // Очищаємо кожну таблицю
                const promises = tables.map(table => {
                    return new Promise((resolve, reject) => {
                        db.run(`DELETE FROM ${table}`, (err) => {
                            if (err) reject(err);
                            else resolve();
                        });
                    });
                });

                // Після очищення всіх таблиць
                Promise.all(promises)
                    .then(() => {
                        // Скидаємо лічильники auto-increment
                        const resetPromises = tables.map(table => {
                            return new Promise((resolve, reject) => {
                                db.run(`DELETE FROM sqlite_sequence WHERE name='${table}'`, (err) => {
                                    if (err) reject(err);
                                    else resolve();
                                });
                            });
                        });

                        return Promise.all(resetPromises);
                    })
                    .then(() => {
                        // Завершуємо транзакцію
                        db.run('COMMIT', (err) => {
                            if (err) return reject(err);
                            console.log('Всі таблиці очищено');
                            // Включаємо перевірку зовнішніх ключів
                            db.run('PRAGMA foreign_keys = ON', (err) => {
                                if (err) return reject(err);
                                resolve();
                            });
                        });
                    })
                    .catch(err => {
                        // Відкат транзакції в разі помилки
                        db.run('ROLLBACK', () => {
                            reject(err);
                        });
                    });
            });
        });
    });
}

// Функція для заповнення користувачів
async function seedUsers() {
    console.log('Заповнення користувачів...');

    // Створюємо адміністраторів
    const admins = [
        { name: 'Адміністратор 1', email: 'admin1@example.com', password: await hashPassword('admin123'), role: 'manager' },
        { name: 'Адміністратор 2', email: 'admin2@example.com', password: await hashPassword('admin123'), role: 'manager' }
    ];

    // Створюємо клієнтів
    const clients = [];
    for (let i = 1; i <= 15; i++) {
        clients.push({
            name: `Клієнт ${i}`,
            email: `client${i}@example.com`,
            password: await hashPassword('client123'),
            role: 'client',
            phone: `+38050${String(1000000 + i).substring(1)}`,
            address: `вул. Квіткова, ${i}, м. Київ`
        });
    }

    // Додаємо всіх користувачів
    const users = [...admins, ...clients];

    return new Promise((resolve, reject) => {
        // Починаємо транзакцію
        db.run('BEGIN TRANSACTION', (err) => {
            if (err) return reject(err);

            const promises = users.map(user => {
                return new Promise((resolve, reject) => {
                    db.run(
                        'INSERT INTO users (name, email, password, role, phone, address) VALUES (?, ?, ?, ?, ?, ?)',
                        [user.name, user.email, user.password, user.role, user.phone || null, user.address || null],
                        function (err) {
                            if (err) reject(err);
                            else resolve(this.lastID);
                        }
                    );
                });
            });

            Promise.all(promises)
                .then(() => {
                    db.run('COMMIT', (err) => {
                        if (err) return reject(err);
                        console.log(`Додано ${users.length} користувачів`);
                        resolve();
                    });
                })
                .catch(err => {
                    db.run('ROLLBACK', () => {
                        reject(err);
                    });
                });
        });
    });
}

// Функція для заповнення категорій
function seedCategories() {
    console.log('Заповнення категорій...');

    const categories = [
        {
            name: 'Троянди',
            description: 'Вишукані та елегантні троянди різних кольорів та сортів',
            image: 'https://images.unsplash.com/photo-1559563362-c667ba5f5480?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80'
        },
        {
            name: 'Букети',
            description: 'Готові композиції з різних квітів на будь-який смак',
            image: 'https://images.unsplash.com/photo-1589244159943-460088ed5c92?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80'
        },
        {
            name: 'Тюльпани',
            description: 'Весняні тюльпани різноманітних кольорів та відтінків',
            image: 'https://images.unsplash.com/photo-1520763185298-1b434c919102?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80'
        },
        {
            name: 'Кімнатні рослини',
            description: 'Різноманітні рослини для дому та офісу',
            image: 'https://images.unsplash.com/photo-1598880765941-e5b7a4e969d3?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80'
        },
        {
            name: 'Весільні квіти',
            description: 'Особливі композиції для весільних церемоній',
            image: 'https://images.unsplash.com/photo-1525328304455-a971a0162dbc?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80'
        }
    ];

    return new Promise((resolve, reject) => {
        db.run('BEGIN TRANSACTION', (err) => {
            if (err) return reject(err);

            const promises = categories.map(category => {
                return new Promise((resolve, reject) => {
                    db.run(
                        'INSERT INTO categories (name, description, image) VALUES (?, ?, ?)',
                        [category.name, category.description, category.image],
                        function (err) {
                            if (err) reject(err);
                            else resolve(this.lastID);
                        }
                    );
                });
            });

            Promise.all(promises)
                .then(() => {
                    db.run('COMMIT', (err) => {
                        if (err) return reject(err);
                        console.log(`Додано ${categories.length} категорій`);
                        resolve();
                    });
                })
                .catch(err => {
                    db.run('ROLLBACK', () => {
                        reject(err);
                    });
                });
        });
    });
}

// Функція для заповнення товарів
function seedProducts() {
    console.log('Заповнення товарів...');

    // Отримуємо категорії з БД, щоб використати їх ID
    return new Promise((resolve, reject) => {
        db.all('SELECT id FROM categories', (err, categories) => {
            if (err) return reject(err);
            if (categories.length === 0) return reject(new Error('Категорії не знайдено'));

            const products = [
                // Категорія "Троянди"
                {
                    name: 'Червона троянда преміум',
                    description: 'Вишукана троянда насиченого червоного кольору. Ідеальний подарунок для коханої людини.',
                    price: 120.00,
                    image: 'https://images.unsplash.com/photo-1518709779341-56cf4535e94b?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },
                {
                    name: 'Біла троянда',
                    description: 'Ніжна біла троянда символізує чистоту та невинність. Ідеальна для весільних букетів.',
                    price: 110.00,
                    image: 'https://images.unsplash.com/photo-1548094990-c16ca90f1f0d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },
                {
                    name: 'Рожева троянда',
                    description: 'Елегантна рожева троянда, що виражає вдячність і захоплення.',
                    price: 115.00,
                    image: 'https://images.unsplash.com/photo-1550236520-7050f3582da0?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },
                {
                    name: 'Жовта троянда',
                    description: 'Сонячна жовта троянда символізує радість і дружбу.',
                    price: 105.00,
                    image: 'https://images.unsplash.com/photo-1590762877344-1104f0e1e4d1?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },
                {
                    name: 'Фіолетова троянда',
                    description: 'Рідкісна фіолетова троянда для особливих випадків.',
                    price: 140.00,
                    image: 'https://images.unsplash.com/photo-1571491242289-d6f714d27727?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },
                {
                    name: 'Червоні троянди (набір 7 шт)',
                    description: 'Набір з 7 червоних троянд преміум класу.',
                    price: 750.00,
                    image: 'https://images.unsplash.com/photo-1548094990-c16ca90f1f0d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },
                {
                    name: 'Мікс троянд (набір 5 шт)',
                    description: 'Набір з 5 троянд різних кольорів.',
                    price: 550.00,
                    image: 'https://images.unsplash.com/photo-1531594652722-3229073863cf?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[0].id,
                    in_stock: true
                },

                // Категорія "Букети"
                {
                    name: 'Весняний букет',
                    description: 'Яскравий весняний букет з тюльпанів, нарцисів і крокусів.',
                    price: 650.00,
                    image: 'https://images.unsplash.com/photo-1490349368332-38177a9973c3?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },
                {
                    name: 'Романтичний букет',
                    description: 'Ніжний букет з троянд, лілій та фрезій для романтичного подарунка.',
                    price: 850.00,
                    image: 'https://images.unsplash.com/photo-1486914890041-6b58f35fd8a5?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },
                {
                    name: 'Святковий букет "Радість"',
                    description: 'Яскравий букет з різноманітних квітів для святкового настрою.',
                    price: 750.00,
                    image: 'https://images.unsplash.com/photo-1537181534458-45dcee76ae90?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },
                {
                    name: 'Букет "Літній настрій"',
                    description: 'Яскравий букет з польових квітів, що нагадує про літо.',
                    price: 550.00,
                    image: 'https://images.unsplash.com/photo-1594900689460-fdbe0d6c455e?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },
                {
                    name: 'Елегантний букет',
                    description: 'Вишуканий букет з орхідей та екзотичних квітів.',
                    price: 1100.00,
                    image: 'https://images.unsplash.com/photo-1561181286-d3fee7d55364?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },
                {
                    name: 'Букет "Сюрприз"',
                    description: 'Унікальний букет, складений флористом з сезонних квітів.',
                    price: 600.00,
                    image: 'https://images.unsplash.com/photo-1563241527-3004b7be0ffd?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },
                {
                    name: 'Букет "Вдячність"',
                    description: 'Ідеальний букет для висловлення подяки з троянд, хризантем та гербер.',
                    price: 700.00,
                    image: 'https://images.unsplash.com/photo-1548385784-7005d6e2953b?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[1].id,
                    in_stock: true
                },

                // Категорія "Тюльпани"
                {
                    name: 'Червоні тюльпани (10 шт)',
                    description: 'Букет з 10 червоних тюльпанів - класичний варіант для подарунка.',
                    price: 350.00,
                    image: 'https://images.unsplash.com/photo-1617665146086-c749cdde56ac?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },
                {
                    name: 'Білі тюльпани (10 шт)',
                    description: 'Ніжні білі тюльпани, що символізують чистоту намірів.',
                    price: 350.00,
                    image: 'https://images.unsplash.com/photo-1521533963861-ea8b9b5834f2?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },
                {
                    name: 'Рожеві тюльпани (10 шт)',
                    description: 'Чарівні рожеві тюльпани для весняного настрою.',
                    price: 350.00,
                    image: 'https://images.unsplash.com/photo-1582436520999-71e7563103ea?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },
                {
                    name: 'Жовті тюльпани (10 шт)',
                    description: 'Сонячні жовті тюльпани для яскравих емоцій.',
                    price: 350.00,
                    image: 'https://images.unsplash.com/photo-1599119567764-b4338a1bfdee?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },
                {
                    name: 'Фіолетові тюльпани (10 шт)',
                    description: 'Оригінальні фіолетові тюльпани для особливих випадків.',
                    price: 400.00,
                    image: 'https://images.unsplash.com/photo-1615887627927-26f7bffd2da4?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },
                {
                    name: 'Мікс тюльпанів (15 шт)',
                    description: 'Яскравий мікс з 15 тюльпанів різних кольорів.',
                    price: 500.00,
                    image: 'https://images.unsplash.com/photo-1558704516-f4b8602d8c90?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },
                {
                    name: 'Тюльпани пістрьові (7 шт)',
                    description: 'Унікальні тюльпани з пістрявими пелюстками для цінителів.',
                    price: 420.00,
                    image: 'https://images.unsplash.com/photo-1615887627931-1b4d12e7800e?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[2].id,
                    in_stock: true
                },

                // Категорія "Кімнатні рослини"
                {
                    name: 'Фікус бенджаміна',
                    description: 'Популярна кімнатна рослина з глянцевим листям, що очищує повітря.',
                    price: 850.00,
                    image: 'https://images.unsplash.com/photo-1614594805320-e6a5734a8bc3?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },
                {
                    name: 'Орхідея фаленопсис',
                    description: 'Елегантна орхідея з великими квітами, що довго цвіте.',
                    price: 750.00,
                    image: 'https://images.unsplash.com/photo-1590871282120-85eb2da7363c?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },
                {
                    name: 'Спатіфіллум (Жіноче щастя)',
                    description: 'Популярна кімнатна рослина з білими квітами, що символізує жіноче щастя.',
                    price: 550.00,
                    image: 'https://images.unsplash.com/photo-1556608832-579d070c3fb5?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },
                {
                    name: 'Сукулент набір (3 шт)',
                    description: 'Набір з 3 різних сукулентів у декоративних горщиках.',
                    price: 450.00,
                    image: 'https://images.unsplash.com/photo-1459156212016-c812468e2115?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },
                {
                    name: 'Монстера делікатесна',
                    description: 'Тропічна рослина з унікальним різьбленим листям.',
                    price: 950.00,
                    image: 'https://images.unsplash.com/photo-1614594895304-fe7116ac3b58?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },
                {
                    name: 'Сансевієрія (Тещин язик)',
                    description: 'Невибаглива рослина з вертикальним листям, ідеальна для початківців.',
                    price: 500.00,
                    image: 'https://images.unsplash.com/photo-1620127807580-990c3ecebd14?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },
                {
                    name: 'Антуріум',
                    description: 'Екзотична рослина з яскравими червоними квітами.',
                    price: 700.00,
                    image: 'https://images.unsplash.com/photo-1590622542930-edae18648b43?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[3].id,
                    in_stock: true
                },

                // Категорія "Весільні квіти"
                {
                    name: 'Весільний букет "Ніжність"',
                    description: 'Розкішний букет для нареченої з білих троянд, півоній та фрезій.',
                    price: 1500.00,
                    image: 'https://images.unsplash.com/photo-1529636798458-92182e662485?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                },
                {
                    name: 'Весільний букет "Романтика"',
                    description: 'Елегантний букет для нареченої з пастельних троянд та орхідей.',
                    price: 1700.00,
                    image: 'https://images.unsplash.com/photo-1556035511-3168381ea4d4?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                },
                {
                    name: 'Весільна бутоньєрка',
                    description: 'Елегантна бутоньєрка для нареченого, що гармонує з букетом нареченої.',
                    price: 250.00,
                    image: 'https://images.unsplash.com/photo-1546011426-49e135afd55d?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                },
                {
                    name: 'Оформлення весільних арок',
                    description: 'Послуга з оформлення весільних арок живими квітами та зеленню.',
                    price: 5000.00,
                    image: 'https://images.unsplash.com/photo-1506836467174-27f1042ee3c7?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                },
                {
                    name: 'Весільні композиції на столи',
                    description: 'Елегантні квіткові композиції для оформлення святкових столів.',
                    price: 800.00,
                    image: 'https://images.unsplash.com/photo-1513076364437-a1c5866e2b02?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                },
                {
                    name: 'Весільний букет "Класика"',
                    description: 'Класичний весільний букет з білих троянд.',
                    price: 1200.00,
                    image: 'https://images.unsplash.com/photo-1571986809942-79718d9cf5cb?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                },
                {
                    name: 'Весільний букет "Екзотика"',
                    description: 'Оригінальний весільний букет з екзотичних квітів та зелені.',
                    price: 2000.00,
                    image: 'https://images.unsplash.com/photo-1599051368235-bcea578e3ad6?ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D&auto=format&fit=crop&w=1000&q=80',
                    category_id: categories[4].id,
                    in_stock: true
                }
            ];

            db.run('BEGIN TRANSACTION', (err) => {
                if (err) return reject(err);

                const promises = products.map(product => {
                    return new Promise((resolve, reject) => {
                        db.run(
                            'INSERT INTO products (name, description, price, image, category_id, in_stock) VALUES (?, ?, ?, ?, ?, ?)',
                            [product.name, product.description, product.price, product.image, product.category_id, product.in_stock ? 1 : 0],
                            function (err) {
                                if (err) reject(err);
                                else resolve(this.lastID);
                            }
                        );
                    });
                });

                Promise.all(promises)
                    .then(() => {
                        db.run('COMMIT', (err) => {
                            if (err) return reject(err);
                            console.log(`Додано ${products.length} товарів`);
                            resolve();
                        });
                    })
                    .catch(err => {
                        db.run('ROLLBACK', () => {
                            reject(err);
                        });
                    });
            });
        });
    });
}

// Функція для заповнення повідомлень чату
async function seedMessages() {
    console.log('Заповнення повідомлень чату...');

    return new Promise((resolve, reject) => {
        // Отримуємо користувачів з БД, щоб використати їх ID
        db.all('SELECT id, role FROM users', (err, users) => {
            if (err) return reject(err);
            if (users.length === 0) return reject(new Error('Користувачів не знайдено'));

            // Відбираємо менеджерів та клієнтів
            const managers = users.filter(user => user.role === 'manager');
            const clients = users.filter(user => user.role === 'client');

            if (managers.length === 0 || clients.length === 0) {
                return reject(new Error('Недостатньо користувачів для створення повідомлень'));
            }

            const messages = [];
            const now = new Date();

            // Для кожного клієнта генеруємо чат з менеджером
            clients.forEach(client => {
                // Вибираємо випадкового менеджера
                const manager = managers[Math.floor(Math.random() * managers.length)];

                // Час для перших повідомлень (декілька днів тому)
                let messageTime = new Date(now);
                messageTime.setDate(messageTime.getDate() - Math.floor(Math.random() * 10));

                // Початок розмови від клієнта
                messages.push({
                    sender_id: client.id,
                    receiver_id: manager.id,
                    content: 'Доброго дня! Хотів(-ла) би дізнатись про наявність квітів для дня народження.',
                    created_at: messageTime.toISOString(),
                    read: 1
                });

                // Відповідь менеджера
                messageTime = new Date(messageTime);
                messageTime.setMinutes(messageTime.getMinutes() + Math.floor(Math.random() * 30));
                messages.push({
                    sender_id: manager.id,
                    receiver_id: client.id,
                    content: 'Вітаю! Так, у нас є багато варіантів. Що саме Вас цікавить: букет, композиція, кімнатна рослина?',
                    created_at: messageTime.toISOString(),
                    read: 1
                });

                // Відповідь клієнта
                messageTime = new Date(messageTime);
                messageTime.setMinutes(messageTime.getMinutes() + Math.floor(Math.random() * 60));
                messages.push({
                    sender_id: client.id,
                    receiver_id: manager.id,
                    content: 'Думаю, букет буде найкращим варіантом. Яка ціна на святкові букети?',
                    created_at: messageTime.toISOString(),
                    read: 1
                });

                // Відповідь менеджера
                messageTime = new Date(messageTime);
                messageTime.setMinutes(messageTime.getMinutes() + Math.floor(Math.random() * 30));
                messages.push({
                    sender_id: manager.id,
                    receiver_id: client.id,
                    content: 'Ціни на святкові букети починаються від 500 грн. Ми можемо запропонувати різні варіанти в залежності від бюджету. Який бюджет Ви розглядаєте?',
                    created_at: messageTime.toISOString(),
                    read: 1
                });

                // Нещодавні повідомлення (вчора або сьогодні)
                messageTime = new Date(now);
                messageTime.setHours(messageTime.getHours() - Math.floor(Math.random() * 24));
                messages.push({
                    sender_id: client.id,
                    receiver_id: manager.id,
                    content: 'Я хотів(-ла) би щось в межах 700-1000 грн. Можете показати приклади таких букетів?',
                    created_at: messageTime.toISOString(),
                    read: 1
                });

                // Остання відповідь менеджера
                messageTime = new Date(messageTime);
                messageTime.setMinutes(messageTime.getMinutes() + Math.floor(Math.random() * 30));
                messages.push({
                    sender_id: manager.id,
                    receiver_id: client.id,
                    content: 'Звичайно! В цій ціновій категорії у нас є чудові варіанти. Можете переглянути їх у нашому каталозі в розділі "Букети". Також можемо зробити індивідуальний букет відповідно до ваших побажань. Коли вам потрібні квіти?',
                    created_at: messageTime.toISOString(),
                    read: Math.random() > 0.5 ? 1 : 0 // Деякі повідомлення непрочитані
                });
            });

            db.run('BEGIN TRANSACTION', (err) => {
                if (err) return reject(err);

                const promises = messages.map(message => {
                    return new Promise((resolve, reject) => {
                        db.run(
                            'INSERT INTO messages (sender_id, receiver_id, content, read, created_at) VALUES (?, ?, ?, ?, ?)',
                            [message.sender_id, message.receiver_id, message.content, message.read, message.created_at],
                            function (err) {
                                if (err) reject(err);
                                else resolve(this.lastID);
                            }
                        );
                    });
                });

                Promise.all(promises)
                    .then(() => {
                        db.run('COMMIT', (err) => {
                            if (err) return reject(err);
                            console.log(`Додано ${messages.length} повідомлень чату`);
                            resolve();
                        });
                    })
                    .catch(err => {
                        db.run('ROLLBACK', () => {
                            reject(err);
                        });
                    });
            });
        });
    });
}

// Запускаємо заповнення бази даних
seedDatabase();