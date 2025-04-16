
const { useState, useEffect, createContext, useContext } = React;

// Спробуємо отримати доступ до об'єктів React Router
console.log('ReactRouter доступний:', !!window.ReactRouter);
console.log('ReactRouterDOM доступний:', !!window.ReactRouterDOM);

// Використовуємо безпечно з перевірками
const BrowserRouter = window.ReactRouterDOM?.BrowserRouter;
const Routes = window.ReactRouterDOM?.Routes;
const Route = window.ReactRouterDOM?.Route;
const Link = window.ReactRouterDOM?.Link;
const Navigate = window.ReactRouterDOM?.Navigate;
const useNavigate = window.ReactRouterDOM?.useNavigate;

// Перевіримо, що всі необхідні компоненти доступні
if (!BrowserRouter || !Routes || !Route || !Link || !Navigate || !useNavigate) {
    console.error('React Router DOM компоненти не доступні. Перевірте імпорти в HTML.');
}


// Для socket.io
const io = window.io;

// Базовий URL API
const API_URL = 'http://localhost:3001/api';

// Контекст аутентифікації
const AuthContext = React.createContext();

// Провайдер аутентифікації
function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [token, setToken] = useState(localStorage.getItem('token'));
    const [socket, setSocket] = useState(null);

    useEffect(() => {
        // Встановлення з'єднання через сокет
        if (token) {
            const newSocket = io('http://localhost:3001');
            newSocket.emit('authenticate', token);
            setSocket(newSocket);

            return () => {
                newSocket.disconnect();
            };
        }
    }, [token]);

    useEffect(() => {
        // При зміні токена перевіряємо користувача
        if (token) {
            localStorage.setItem('token', token);
            fetchUser();
        } else {
            localStorage.removeItem('token');
            setUser(null);
            setLoading(false);
        }
    }, [token]);

    const fetchUser = async () => {
        try {
            const response = await fetch(`${API_URL}/me`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const userData = await response.json();
                setUser(userData);
            } else {
                setToken(null);
            }
        } catch (error) {
            console.error('Помилка при отриманні даних користувача:', error);
            setToken(null);
        } finally {
            setLoading(false);
        }
    };

    const login = async (email, password) => {
        try {
            const response = await fetch(`${API_URL}/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email, password })
            });

            const data = await response.json();

            if (response.ok) {
                setToken(data.token);
                return { success: true };
            } else {
                return { success: false, message: data.message };
            }
        } catch (error) {
            console.error('Помилка при вході:', error);
            return { success: false, message: 'Помилка при вході. Спробуйте пізніше.' };
        }
    };

    const register = async (name, email, password, role = 'client') => {
        try {
            const response = await fetch(`${API_URL}/register`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ name, email, password, role })
            });

            const data = await response.json();

            if (response.ok) {
                setToken(data.token);
                return { success: true };
            } else {
                return { success: false, message: data.message };
            }
        } catch (error) {
            console.error('Помилка при реєстрації:', error);
            return { success: false, message: 'Помилка при реєстрації. Спробуйте пізніше.' };
        }
    };

    const logout = () => {
        setToken(null);
        if (socket) {
            socket.disconnect();
            setSocket(null);
        }
    };

    const updateProfile = async (userData) => {
        try {
            const response = await fetch(`${API_URL}/users/profile`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(userData)
            });

            const data = await response.json();

            if (response.ok) {
                fetchUser(); // Оновлюємо дані користувача
                return { success: true };
            } else {
                return { success: false, message: data.message };
            }
        } catch (error) {
            console.error('Помилка при оновленні профілю:', error);
            return { success: false, message: 'Помилка при оновленні профілю. Спробуйте пізніше.' };
        }
    };

    return (
        <AuthContext.Provider value={{
            user,
            loading,
            token,
            socket,
            login,
            register,
            logout,
            updateProfile
        }}>
            {children}
        </AuthContext.Provider>
    );
}

// Хук для використання контексту аутентифікації
function useAuth() {
    return React.useContext(AuthContext);
}

// Компонент для захищених маршрутів
function PrivateRoute({ element, roles = [] }) {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="loading">Завантаження...</div>;
    }

    if (!user) {
        return <Navigate to="/login" />;
    }

    if (roles.length > 0 && !roles.includes(user.role)) {
        return <Navigate to="/" />;
    }

    return element;
}

// Компонент для незахищених маршрутів (для неавторизованих користувачів)
function PublicRoute({ element, restricted = false }) {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="loading">Завантаження...</div>;
    }

    if (user && restricted) {
        return <Navigate to="/" />;
    }

    return element;
}

// Головний компонент App
function App() {
    return (
        <Router>
            <AuthProvider>
                <div className="app">
                    <Header />
                    <main className="main-content">
                        <Routes>
                            <Route path="/" element={<Home />} />
                            <Route path="/login" element={<PublicRoute element={<Login />} restricted={true} />} />
                            <Route path="/register" element={<PublicRoute element={<Register />} restricted={true} />} />
                            <Route path="/products" element={<ProductList />} />
                            <Route path="/products/:id" element={<ProductDetail />} />
                            <Route path="/cart" element={<PrivateRoute element={<Cart />} roles={['client']} />} />
                            <Route path="/profile" element={<PrivateRoute element={<Profile />} />} />
                            <Route path="/orders" element={<PrivateRoute element={<Orders />} roles={['client', 'manager']} />} />
                            <Route path="/chat" element={<PrivateRoute element={<Chat />} roles={['client', 'manager']} />} />
                            <Route path="/admin/products" element={<PrivateRoute element={<AdminProducts />} roles={['manager']} />} />
                            <Route path="/admin/categories" element={<PrivateRoute element={<AdminCategories />} roles={['manager']} />} />
                            <Route path="/admin/users" element={<PrivateRoute element={<AdminUsers />} roles={['manager']} />} />
                            <Route path="*" element={<NotFound />} />
                        </Routes>
                    </main>
                    <Footer />
                </div>
            </AuthProvider>
        </Router>
    );
}

// Компонент Header
function Header() {
    const { user, logout } = useAuth();
    const [isOpen, setIsOpen] = useState(false);
    const [cartCount, setCartCount] = useState(0);

    useEffect(() => {
        if (user && user.role === 'client') {
            // Завантажуємо кількість товарів у кошику
            const cart = JSON.parse(localStorage.getItem('cart') || '[]');
            setCartCount(cart.reduce((total, item) => total + item.quantity, 0));
        }
    }, [user]);

    const toggleMenu = () => {
        setIsOpen(!isOpen);
    };

    return (
        <header className="header">
            <div className="container header-container">
                <div className="logo">
                    <Link to="/">Квіткова Лавка</Link>
                </div>

                <button className="menu-toggle" onClick={toggleMenu}>
                    <span></span>
                    <span></span>
                    <span></span>
                </button>

                <nav className={`nav ${isOpen ? 'open' : ''}`}>
                    <ul className="nav-list">
                        <li className="nav-item">
                            <Link to="/" onClick={() => setIsOpen(false)}>Головна</Link>
                        </li>
                        <li className="nav-item">
                            <Link to="/products" onClick={() => setIsOpen(false)}>Каталог</Link>
                        </li>

                        {user ? (
                            <>
                                {user.role === 'client' && (
                                    <li className="nav-item">
                                        <Link to="/cart" onClick={() => setIsOpen(false)}>
                                            Кошик {cartCount > 0 && <span className="cart-badge">{cartCount}</span>}
                                        </Link>
                                    </li>
                                )}

                                <li className="nav-item">
                                    <Link to="/profile" onClick={() => setIsOpen(false)}>Профіль</Link>
                                </li>

                                <li className="nav-item">
                                    <Link to="/orders" onClick={() => setIsOpen(false)}>Замовлення</Link>
                                </li>

                                <li className="nav-item">
                                    <Link to="/chat" onClick={() => setIsOpen(false)}>Чат</Link>
                                </li>

                                {user.role === 'manager' && (
                                    <li className="nav-item dropdown">
                                        <span className="dropdown-toggle">Адмін</span>
                                        <ul className="dropdown-menu">
                                            <li>
                                                <Link to="/admin/products" onClick={() => setIsOpen(false)}>Товари</Link>
                                            </li>
                                            <li>
                                                <Link to="/admin/categories" onClick={() => setIsOpen(false)}>Категорії</Link>
                                            </li>
                                            <li>
                                                <Link to="/admin/users" onClick={() => setIsOpen(false)}>Користувачі</Link>
                                            </li>
                                        </ul>
                                    </li>
                                )}

                                <li className="nav-item">
                                    <button className="btn-link" onClick={() => { logout(); setIsOpen(false); }}>Вихід</button>
                                </li>
                            </>
                        ) : (
                            <>
                                <li className="nav-item">
                                    <Link to="/login" onClick={() => setIsOpen(false)}>Вхід</Link>
                                </li>
                                <li className="nav-item">
                                    <Link to="/register" onClick={() => setIsOpen(false)}>Реєстрація</Link>
                                </li>
                            </>
                        )}
                    </ul>
                </nav>
            </div>
        </header>
    );
}

// Компонент Footer
function Footer() {
    return (
        <footer className="footer">
            <div className="container">
                <div className="footer-content">
                    <div className="footer-section">
                        <h3>Квіткова Лавка</h3>
                        <p>Ваш надійний партнер у світі квітів. Ми допоможемо зробити будь-який день особливим!</p>
                    </div>

                    <div className="footer-section">
                        <h3>Контакти</h3>
                        <p>Телефон: +380 50 123 4567</p>
                        <p>Email: info@flower-shop.ua</p>
                        <p>Адреса: м. Київ, вул. Квіткова, 12</p>
                    </div>

                    <div className="footer-section">
                        <h3>Соціальні мережі</h3>
                        <div className="social-links">
                            <a href="#" className="social-link">Facebook</a>
                            <a href="#" className="social-link">Instagram</a>
                            <a href="#" className="social-link">Telegram</a>
                        </div>
                    </div>
                </div>

                <div className="footer-bottom">
                    <p>&copy; {new Date().getFullYear()} Квіткова Лавка. Усі права захищені.</p>
                </div>
            </div>
        </footer>
    );
}

// Компонент Home
function Home() {
    const [categories, setCategories] = useState([]);
    const [featuredProducts, setFeaturedProducts] = useState([]);

    useEffect(() => {
        // Завантаження категорій
        fetch(`${API_URL}/categories`)
            .then(response => response.json())
            .then(data => setCategories(data))
            .catch(error => console.error('Помилка при завантаженні категорій:', error));

        // Завантаження вибраних товарів
        fetch(`${API_URL}/products?limit=6`)
            .then(response => response.json())
            .then(data => setFeaturedProducts(data))
            .catch(error => console.error('Помилка при завантаженні товарів:', error));
    }, []);

    return (
        <div className="home-page">
            <section className="hero">
                <div className="container">
                    <div className="hero-content">
                        <h1>Ласкаво просимо до Квіткової Лавки</h1>
                        <p>Тут ви знайдете найкращі квіти для будь-якого випадку</p>
                        <Link to="/products" className="btn btn-primary">Переглянути каталог</Link>
                    </div>
                </div>
            </section>

            <section className="categories section">
                <div className="container">
                    <h2 className="section-title">Категорії</h2>

                    <div className="categories-grid">
                        {categories.map(category => (
                            <div key={category.id} className="category-card">
                                <Link to={`/products?category=${category.id}`}>
                                    <div className="category-image">
                                        <img src={category.image || 'https://via.placeholder.com/300'} alt={category.name} />
                                    </div>
                                    <h3 className="category-name">{category.name}</h3>
                                </Link>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            <section className="featured-products section">
                <div className="container">
                    <h2 className="section-title">Популярні товари</h2>

                    <div className="products-grid">
                        {featuredProducts.map(product => (
                            <div key={product.id} className="product-card">
                                <Link to={`/products/${product.id}`}>
                                    <div className="product-image">
                                        <img src={product.image || 'https://via.placeholder.com/300'} alt={product.name} />
                                    </div>
                                    <div className="product-info">
                                        <h3 className="product-name">{product.name}</h3>
                                        <p className="product-price">{product.price.toFixed(2)} грн</p>
                                    </div>
                                </Link>
                            </div>
                        ))}
                    </div>

                    <div className="text-center mt-4">
                        <Link to="/products" className="btn btn-secondary">Переглянути всі товари</Link>
                    </div>
                </div>
            </section>
        </div>
    );
}

// Компонент Login
function Login() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        email: '',
        password: ''
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        const { email, password } = formData;

        if (!email || !password) {
            setError('Усі поля обов\'язкові');
            setLoading(false);
            return;
        }

        const result = await login(email, password);

        if (result.success) {
            navigate('/');
        } else {
            setError(result.message);
        }

        setLoading(false);
    };

    return (
        <div className="auth-page">
            <div className="container">
                <div className="auth-form-container">
                    <h2>Вхід в аккаунт</h2>

                    {error && <div className="alert alert-danger">{error}</div>}

                    <form className="auth-form" onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label htmlFor="email">Email</label>
                            <input
                                type="email"
                                id="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="password">Пароль</label>
                            <input
                                type="password"
                                id="password"
                                name="password"
                                value={formData.password}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <button type="submit" className="btn btn-primary w-100" disabled={loading}>
                            {loading ? 'Завантаження...' : 'Увійти'}
                        </button>
                    </form>

                    <div className="auth-links">
                        <p>Немає аккаунту? <Link to="/register">Зареєструватися</Link></p>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Компонент Register
function Register() {
    const { register } = useAuth();
    const navigate = useNavigate();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        password: '',
        confirmPassword: '',
        role: 'client'
    });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        const { name, email, password, confirmPassword, role } = formData;

        if (!name || !email || !password || !confirmPassword) {
            setError('Усі поля обов\'язкові');
            setLoading(false);
            return;
        }

        if (password !== confirmPassword) {
            setError('Паролі не співпадають');
            setLoading(false);
            return;
        }

        const result = await register(name, email, password, role);

        if (result.success) {
            navigate('/');
        } else {
            setError(result.message);
        }

        setLoading(false);
    };

    return (
        <div className="auth-page">
            <div className="container">
                <div className="auth-form-container">
                    <h2>Реєстрація</h2>

                    {error && <div className="alert alert-danger">{error}</div>}

                    <form className="auth-form" onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label htmlFor="name">Ім'я</label>
                            <input
                                type="text"
                                id="name"
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="email">Email</label>
                            <input
                                type="email"
                                id="email"
                                name="email"
                                value={formData.email}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="password">Пароль</label>
                            <input
                                type="password"
                                id="password"
                                name="password"
                                value={formData.password}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="confirmPassword">Підтвердіть пароль</label>
                            <input
                                type="password"
                                id="confirmPassword"
                                name="confirmPassword"
                                value={formData.confirmPassword}
                                onChange={handleChange}
                                required
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="role">Роль</label>
                            <select
                                id="role"
                                name="role"
                                value={formData.role}
                                onChange={handleChange}
                            >
                                <option value="client">Клієнт</option>
                                <option value="manager">Менеджер</option>
                            </select>
                        </div>

                        <button type="submit" className="btn btn-primary w-100" disabled={loading}>
                            {loading ? 'Завантаження...' : 'Зареєструватися'}
                        </button>
                    </form>

                    <div className="auth-links">
                        <p>Вже є аккаунт? <Link to="/login">Увійти</Link></p>
                    </div>
                </div>
            </div>
        </div>
    );
}

// Компонент ProductList (Каталог)
function ProductList() {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(false);
    const [filters, setFilters] = useState({
        category: '',
        search: '',
        sort: 'newest'
    });

    useEffect(() => {
        // Завантаження категорій
        fetch(`${API_URL}/categories`)
            .then(response => response.json())
            .then(data => setCategories(data))
            .catch(error => console.error('Помилка при завантаженні категорій:', error));

        // Завантаження товарів з початковими фільтрами
        fetchProducts();
    }, []);

    useEffect(() => {
        fetchProducts();
    }, [filters]);

    const fetchProducts = () => {
        setLoading(true);

        let queryParams = new URLSearchParams();

        if (filters.category) {
            queryParams.append('category', filters.category);
        }

        if (filters.search) {
            queryParams.append('search', filters.search);
        }

        if (filters.sort) {
            queryParams.append('sort', filters.sort);
        }

        fetch(`${API_URL}/products?${queryParams.toString()}`)
            .then(response => response.json())
            .then(data => {
                setProducts(data);
                setLoading(false);
            })
            .catch(error => {
                console.error('Помилка при завантаженні товарів:', error);
                setLoading(false);
            });
    };

    const handleFilterChange = (e) => {
        setFilters({
            ...filters,
            [e.target.name]: e.target.value
        });
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        fetchProducts();
    };

    return (
        <div className="catalog-page">
            <div className="container">
                <h1 className="page-title">Каталог товарів</h1>

                <div className="filters-panel">
                    <form className="search-form" onSubmit={handleSearchSubmit}>
                        <input
                            type="text"
                            name="search"
                            placeholder="Пошук товарів..."
                            value={filters.search}
                            onChange={handleFilterChange}
                        />
                        <button type="submit" className="btn btn-primary">Пошук</button>
                    </form>

                    <div className="filter-controls">
                        <div className="filter-item">
                            <label htmlFor="category">Категорія:</label>
                            <select
                                id="category"
                                name="category"
                                value={filters.category}
                                onChange={handleFilterChange}
                            >
                                <option value="">Усі категорії</option>
                                {categories.map(category => (
                                    <option key={category.id} value={category.id}>{category.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="filter-item">
                            <label htmlFor="sort">Сортування:</label>
                            <select
                                id="sort"
                                name="sort"
                                value={filters.sort}
                                onChange={handleFilterChange}
                            >
                                <option value="newest">Найновіші</option>
                                <option value="price_asc">Ціна: від низької до високої</option>
                                <option value="price_desc">Ціна: від високої до низької</option>
                                <option value="name_asc">Назва: А-Я</option>
                                <option value="name_desc">Назва: Я-А</option>
                            </select>
                        </div>
                    </div>
                </div>

                {loading ? (
                    <div className="loading">Завантаження товарів...</div>
                ) : products.length === 0 ? (
                    <div className="no-results">Товари не знайдено</div>
                ) : (
                    <div className="products-grid">
                        {products.map(product => (
                            <div key={product.id} className="product-card">
                                <Link to={`/products/${product.id}`}>
                                    <div className="product-image">
                                        <img src={product.image || 'https://via.placeholder.com/300'} alt={product.name} />
                                    </div>
                                    <div className="product-info">
                                        <h3 className="product-name">{product.name}</h3>
                                        <p className="product-price">{product.price.toFixed(2)} грн</p>
                                        <p className="product-category">{product.category_name}</p>
                                    </div>
                                </Link>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// Компонент ProductDetail
function ProductDetail() {
    const { id } = useParams();
    const { user, token } = useAuth();
    const navigate = useNavigate();
    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [quantity, setQuantity] = useState(1);

    useEffect(() => {
        // Завантаження даних про товар
        const headers = token ? { 'Authorization': `Bearer ${token}` } : {};

        fetch(`${API_URL}/products/${id}`, { headers })
            .then(response => {
                if (!response.ok) {
                    throw new Error('Товар не знайдено');
                }
                return response.json();
            })
            .then(data => {
                setProduct(data);
                setLoading(false);
            })
            .catch(error => {
                console.error('Помилка при завантаженні товару:', error);
                setError(error.message || 'Помилка при завантаженні товару');
                setLoading(false);
            });
    }, [id, token]);

    const handleQuantityChange = (e) => {
        const value = parseInt(e.target.value);
        if (value > 0) {
            setQuantity(value);
        }
    };

    const addToCart = () => {
        if (!user) {
            navigate('/login');
            return;
        }

        if (user.role !== 'client') {
            alert('Тільки клієнти можуть додавати товари в кошик');
            return;
        }

        const cart = JSON.parse(localStorage.getItem('cart') || '[]');

        // Перевіряємо, чи товар вже є в кошику
        const existingItemIndex = cart.findIndex(item => item.product_id === product.id);

        if (existingItemIndex !== -1) {
            // Оновлюємо кількість, якщо товар вже є в кошику
            cart[existingItemIndex].quantity += quantity;
        } else {
            // Додаємо новий товар
            cart.push({
                product_id: product.id,
                name: product.name,
                price: product.price,
                image: product.image,
                quantity
            });
        }

        localStorage.setItem('cart', JSON.stringify(cart));
        alert(`Товар "${product.name}" додано до кошика`);

        // Тригер оновлення кількості товарів у кошику в Header
        window.dispatchEvent(new Event('cartUpdated'));
    };

    if (loading) {
        return <div className="loading">Завантаження...</div>;
    }

    if (error) {
        return <div className="error">{error}</div>;
    }

    if (!product) {
        return <div className="not-found">Товар не знайдено</div>;
    }

    return (
        <div className="product-detail-page">
            <div className="container">
                <div className="product-detail">
                    <div className="product-image">
                        <img src={product.image || 'https://via.placeholder.com/500'} alt={product.name} />
                    </div>

                    <div className="product-info">
                        <h1 className="product-name">{product.name}</h1>
                        <p className="product-price">{product.price.toFixed(2)} грн</p>
                        <p className="product-category">Категорія: {product.category_name}</p>

                        <div className="product-description">
                            <h3>Опис</h3>
                            <p>{product.description || 'Опис відсутній'}</p>
                        </div>

                        {product.in_stock ? (
                            <div className="product-actions">
                                <div className="quantity-control">
                                    <label htmlFor="quantity">Кількість:</label>
                                    <input
                                        type="number"
                                        id="quantity"
                                        min="1"
                                        value={quantity}
                                        onChange={handleQuantityChange}
                                    />
                                </div>

                                <button
                                    className="btn btn-primary btn-add-to-cart"
                                    onClick={addToCart}
                                    disabled={user && user.role !== 'client'}
                                >
                                    Додати до кошика
                                </button>
                            </div>
                        ) : (
                            <div className="out-of-stock">
                                <p>Товар тимчасово відсутній</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// Компонент Cart
function Cart() {
    const { user, token } = useAuth();
    const navigate = useNavigate();
    const [cart, setCart] = useState([]);
    const [totalPrice, setTotalPrice] = useState(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        // Завантаження кошика з localStorage
        const storedCart = JSON.parse(localStorage.getItem('cart') || '[]');
        setCart(storedCart);

        // Розрахунок загальної вартості
        const total = storedCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        setTotalPrice(total);
    }, []);

    const updateQuantity = (index, newQuantity) => {
        if (newQuantity < 1) return;

        const updatedCart = [...cart];
        updatedCart[index].quantity = newQuantity;

        setCart(updatedCart);
        localStorage.setItem('cart', JSON.stringify(updatedCart));

        // Оновлення загальної вартості
        const total = updatedCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        setTotalPrice(total);

        // Тригер оновлення кількості товарів у кошику в Header
        window.dispatchEvent(new Event('cartUpdated'));
    };

    const removeItem = (index) => {
        const updatedCart = [...cart];
        updatedCart.splice(index, 1);

        setCart(updatedCart);
        localStorage.setItem('cart', JSON.stringify(updatedCart));

        // Оновлення загальної вартості
        const total = updatedCart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        setTotalPrice(total);

        // Тригер оновлення кількості товарів у кошику в Header
        window.dispatchEvent(new Event('cartUpdated'));
    };

    const clearCart = () => {
        setCart([]);
        localStorage.setItem('cart', JSON.stringify([]));
        setTotalPrice(0);

        // Тригер оновлення кількості товарів у кошику в Header
        window.dispatchEvent(new Event('cartUpdated'));
    };

    const handleCheckout = async () => {
        if (cart.length === 0) {
            setError('Кошик порожній');
            return;
        }

        setLoading(true);
        setError('');

        try {
            // Форматуємо дані для створення замовлення
            const orderData = {
                products: cart.map(item => ({
                    product_id: item.product_id,
                    quantity: item.quantity,
                    price: item.price
                })),
                total_price: totalPrice
            };

            const response = await fetch(`${API_URL}/orders`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(orderData)
            });

            const data = await response.json();

            if (response.ok) {
                // Замовлення успішно створено, виконуємо симуляцію оплати
                const paymentResponse = await fetch(`${API_URL}/payments/simulate`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        payment_id: data.payment_id,
                        order_id: data.order.id
                    })
                });

                const paymentData = await paymentResponse.json();

                if (paymentResponse.ok) {
                    // Оплата пройшла успішно
                    clearCart();
                    alert('Замовлення успішно оформлено та оплачено!');
                    navigate('/orders');
                } else {
                    setError(paymentData.message || 'Помилка при оплаті замовлення');
                }
            } else {
                setError(data.message || 'Помилка при створенні замовлення');
            }
        } catch (error) {
            setError('Помилка при оформленні замовлення');
            console.error('Помилка при оформленні замовлення:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="cart-page">
            <div className="container">
                <h1 className="page-title">Кошик</h1>

                {error && <div className="alert alert-danger">{error}</div>}

                {cart.length === 0 ? (
                    <div className="empty-cart">
                        <p>Ваш кошик порожній</p>
                        <Link to="/products" className="btn btn-primary">Перейти до каталогу</Link>
                    </div>
                ) : (
                    <>
                        <div className="cart-items">
                            {cart.map((item, index) => (
                                <div key={index} className="cart-item">
                                    <div className="item-image">
                                        <img src={item.image || 'https://via.placeholder.com/100'} alt={item.name} />
                                    </div>

                                    <div className="item-details">
                                        <h3 className="item-name">{item.name}</h3>
                                        <p className="item-price">{item.price.toFixed(2)} грн</p>
                                    </div>

                                    <div className="item-quantity">
                                        <button
                                            className="btn btn-sm btn-outline"
                                            onClick={() => updateQuantity(index, item.quantity - 1)}
                                        >
                                            -
                                        </button>
                                        <span>{item.quantity}</span>
                                        <button
                                            className="btn btn-sm btn-outline"
                                            onClick={() => updateQuantity(index, item.quantity + 1)}
                                        >
                                            +
                                        </button>
                                    </div>

                                    <div className="item-total">
                                        <p>{(item.price * item.quantity).toFixed(2)} грн</p>
                                    </div>

                                    <button
                                        className="btn btn-sm btn-danger"
                                        onClick={() => removeItem(index)}
                                    >
                                        Видалити
                                    </button>
                                </div>
                            ))}
                        </div>

                        <div className="cart-summary">
                            <div className="cart-total">
                                <h3>Загальна сума:</h3>
                                <p>{totalPrice.toFixed(2)} грн</p>
                            </div>

                            <div className="cart-actions">
                                <button
                                    className="btn btn-outline"
                                    onClick={clearCart}
                                >
                                    Очистити кошик
                                </button>
                                <button
                                    className="btn btn-primary"
                                    onClick={handleCheckout}
                                    disabled={loading}
                                >
                                    {loading ? 'Обробка...' : 'Оформити замовлення'}
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

// Компонент Profile
function Profile() {
    const { user, updateProfile } = useAuth();
    const [formData, setFormData] = useState({
        name: '',
        phone: '',
        address: '',
        password: '',
        confirmPassword: ''
    });
    const [viewHistory, setViewHistory] = useState([]);
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState('profile');

    useEffect(() => {
        if (user) {
            setFormData({
                name: user.name || '',
                phone: user.phone || '',
                address: user.address || '',
                password: '',
                confirmPassword: ''
            });
        }

        // Завантаження історії переглядів для клієнтів
        if (user && user.role === 'client') {
            fetchViewHistory();
        }
    }, [user]);

    const fetchViewHistory = async () => {
        try {
            const response = await fetch(`${API_URL}/view-history`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                setViewHistory(data);
            }
        } catch (error) {
            console.error('Помилка при завантаженні історії переглядів:', error);
        }
    };

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage('');
        setError('');

        // Перевірка паролів, якщо вони вказані
        if (formData.password && formData.password !== formData.confirmPassword) {
            setError('Паролі не співпадають');
            return;
        }

        setLoading(true);

        // Підготовка даних для оновлення
        const updateData = {
            name: formData.name,
            phone: formData.phone,
            address: formData.address
        };

        // Додаємо пароль, якщо він був введений
        if (formData.password) {
            updateData.password = formData.password;
        }

        const result = await updateProfile(updateData);

        if (result.success) {
            setMessage('Профіль успішно оновлено');

            // Очищаємо поля пароля
            setFormData({
                ...formData,
                password: '',
                confirmPassword: ''
            });
        } else {
            setError(result.message || 'Помилка при оновленні профілю');
        }

        setLoading(false);
    };

    return (
        <div className="profile-page">
            <div className="container">
                <h1 className="page-title">Мій профіль</h1>

                <div className="profile-tabs">
                    <div
                        className={`profile-tab ${activeTab === 'profile' ? 'active' : ''}`}
                        onClick={() => setActiveTab('profile')}
                    >
                        Особисті дані
                    </div>

                    {user && user.role === 'client' && (
                        <div
                            className={`profile-tab ${activeTab === 'history' ? 'active' : ''}`}
                            onClick={() => setActiveTab('history')}
                        >
                            Історія переглядів
                        </div>
                    )}
                </div>

                <div className="profile-content">
                    {activeTab === 'profile' && (
                        <div className="profile-form-container">
                            {message && <div className="alert alert-success">{message}</div>}
                            {error && <div className="alert alert-danger">{error}</div>}

                            <form className="profile-form" onSubmit={handleSubmit}>
                                <div className="form-group">
                                    <label htmlFor="name">Ім'я</label>
                                    <input
                                        type="text"
                                        id="name"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="email">Email</label>
                                    <input
                                        type="email"
                                        id="email"
                                        value={user?.email || ''}
                                        disabled
                                    />
                                    <small className="form-text text-muted">Email не можна змінити</small>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="phone">Телефон</label>
                                    <input
                                        type="tel"
                                        id="phone"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="address">Адреса</label>
                                    <textarea
                                        id="address"
                                        name="address"
                                        value={formData.address}
                                        onChange={handleChange}
                                        rows="3"
                                    ></textarea>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="password">Новий пароль</label>
                                    <input
                                        type="password"
                                        id="password"
                                        name="password"
                                        value={formData.password}
                                        onChange={handleChange}
                                    />
                                    <small className="form-text text-muted">Залиште пустим, якщо не хочете змінювати пароль</small>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="confirmPassword">Підтвердження нового пароля</label>
                                    <input
                                        type="password"
                                        id="confirmPassword"
                                        name="confirmPassword"
                                        value={formData.confirmPassword}
                                        onChange={handleChange}
                                    />
                                </div>

                                <button type="submit" className="btn btn-primary" disabled={loading}>
                                    {loading ? 'Збереження...' : 'Зберегти зміни'}
                                </button>
                            </form>
                        </div>
                    )}

                    {activeTab === 'history' && (
                        <div className="view-history">
                            <h2>Історія переглядів</h2>

                            {viewHistory.length === 0 ? (
                                <p className="no-history">Ви ще не переглядали товари</p>
                            ) : (
                                <div className="products-grid">
                                    {viewHistory.map((item, index) => (
                                        <div key={index} className="product-card">
                                            <Link to={`/products/${item.product_id}`}>
                                                <div className="product-image">
                                                    <img src={item.image || 'https://via.placeholder.com/300'} alt={item.name} />
                                                </div>
                                                <div className="product-info">
                                                    <h3 className="product-name">{item.name}</h3>
                                                    <p className="product-price">{item.price.toFixed(2)} грн</p>
                                                    <p className="product-category">{item.category_name}</p>
                                                    <p className="view-date">
                                                        Переглянуто: {new Date(item.viewed_at).toLocaleString('uk-UA')}
                                                    </p>
                                                </div>
                                            </Link>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

// Компонент Orders
function Orders() {
    const { user, token } = useAuth();
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        fetchOrders();
    }, [token]);

    const fetchOrders = async () => {
        try {
            const response = await fetch(`${API_URL}/orders`, {
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                const data = await response.json();
                setOrders(data);
            } else {
                throw new Error('Помилка при завантаженні замовлень');
            }
        } catch (error) {
            setError(error.message || 'Помилка при завантаженні замовлень');
        } finally {
            setLoading(false);
        }
    };

    const updateOrderStatus = async (orderId, status) => {
        try {
            const response = await fetch(`${API_URL}/orders/${orderId}/status`, {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ status })
            });

            if (response.ok) {
                // Оновлюємо список замовлень
                fetchOrders();
            } else {
                const data = await response.json();
                throw new Error(data.message || 'Помилка при оновленні статусу замовлення');
            }
        } catch (error) {
            alert(error.message);
        }
    };

    // Функція для відображення статусу замовлення
    const getStatusText = (status) => {
        switch (status) {
            case 'pending': return 'В обробці';
            case 'paid': return 'Оплачено';
            case 'shipped': return 'Відправлено';
            case 'delivered': return 'Доставлено';
            case 'cancelled': return 'Скасовано';
            default: return 'Невідомий статус';
        }
    };

    // Функція для визначення класу статусу
    const getStatusClass = (status) => {
        switch (status) {
            case 'pending': return 'status-pending';
            case 'paid': return 'status-paid';
            case 'shipped': return 'status-shipped';
            case 'delivered': return 'status-delivered';
            case 'cancelled': return 'status-cancelled';
            default: return '';
        }
    };

    if (loading) {
        return <div className="loading">Завантаження замовлень...</div>;
    }

    if (error) {
        return <div className="error">{error}</div>;
    }

    return (
        <div className="orders-page">
            <div className="container">
                <h1 className="page-title">
                    {user.role === 'manager' ? 'Всі замовлення' : 'Мої замовлення'}
                </h1>

                {orders.length === 0 ? (
                    <div className="no-orders">
                        <p>Замовлень не знайдено</p>
                    </div>
                ) : (
                    <div className="orders-list">
                        {orders.map(order => (
                            <div key={order.id} className="order-card">
                                <div className="order-header">
                                    <h3 className="order-id">
                                        Замовлення #{order.id}
                                    </h3>
                                    <span className={`order-status ${getStatusClass(order.status)}`}>
                                        {getStatusText(order.status)}
                                    </span>
                                </div>

                                <div className="order-info">
                                    <p className="order-date">
                                        Дата: {new Date(order.created_at).toLocaleString('uk-UA')}
                                    </p>
                                    <p className="order-total">
                                        Сума: {order.total_price.toFixed(2)} грн
                                    </p>

                                    {user.role === 'manager' && (
                                        <p className="order-client">
                                            Клієнт: {order.user_name} ({order.user_email})
                                        </p>
                                    )}

                                    {user.role === 'manager' && (
                                        <div className="order-status-control">
                                            <label>Змінити статус:</label>
                                            <select
                                                value={order.status}
                                                onChange={(e) => updateOrderStatus(order.id, e.target.value)}
                                            >
                                                <option value="pending">В обробці</option>
                                                <option value="paid">Оплачено</option>
                                                <option value="shipped">Відправлено</option>
                                                <option value="delivered">Доставлено</option>
                                                <option value="cancelled">Скасовано</option>
                                            </select>
                                        </div>
                                    )}
                                </div>

                                <div className="order-items">
                                    <h4>Товари в замовленні:</h4>
                                    {order.items && order.items.map(item => (
                                        <div key={item.id} className="order-item">
                                            <div className="item-image">
                                                <img src={item.image || 'https://via.placeholder.com/50'} alt={item.name} />
                                            </div>
                                            <div className="item-info">
                                                <h5 className="item-name">{item.name}</h5>
                                                <p className="item-price">{item.price.toFixed(2)} грн x {item.quantity}</p>
                                            </div>
                                            <div className="item-total">
                                                {(item.price * item.quantity).toFixed(2)} грн
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// Компонент Chat
function Chat() {
    const { user, socket } = useAuth();
    const [contacts, setContacts] = useState([]);
    const [selectedContact, setSelectedContact] = useState(null);
    const [messages, setMessages] = useState([]);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const messagesEndRef = React.useRef(null);

    useEffect(() => {
        if (socket) {
            // Завантаження контактів в залежності від ролі
            if (user.role === 'manager') {
                // Менеджер отримує список всіх клієнтів
                fetch(`${API_URL}/users`, {
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('token')}`
                    }
                })
                    .then(response => response.json())
                    .then(data => {
                        setContacts(data);
                        setLoading(false);
                    })
                    .catch(error => {
                        console.error('Помилка при завантаженні контактів:', error);
                        setLoading(false);
                    });
            } else {
                // Клієнт отримує список всіх менеджерів
                fetch(`${API_URL}/users?role=manager`, {
                    headers: {
                        'Authorization': `Bearer ${localStorage.getItem('token')}`
                    }
                })
                    .then(response => response.json())
                    .then(data => {
                        setContacts(data);
                        setLoading(false);

                        // Якщо є менеджери, вибираємо першого за замовчуванням
                        if (data.length > 0) {
                            setSelectedContact(data[0]);
                        }
                    })
                    .catch(error => {
                        console.error('Помилка при завантаженні контактів:', error);
                        setLoading(false);
                    });
            }

            // Прослуховування нових повідомлень
            socket.on('message', (message) => {
                setMessages(prevMessages => [...prevMessages, message]);

                // Відзначаємо повідомлення як прочитане, якщо воно для нас
                if (message.receiver_id === user.id) {
                    socket.emit('mark_read', { message_ids: [message.id] });
                }
            });

            // Отримання історії чату при виборі контакту
            socket.on('chat_history', (history) => {
                setMessages(history);
            });

            // Отримання непрочитаних повідомлень
            socket.on('unread_messages', (messages) => {
                console.log('Отримано непрочитані повідомлення:', messages);
            });

            // Очищення при розмонтуванні
            return () => {
                socket.off('message');
                socket.off('chat_history');
                socket.off('unread_messages');
            };
        }
    }, [socket, user]);

    useEffect(() => {
        // При виборі контакту завантажуємо історію чату
        if (socket && selectedContact) {
            socket.emit('get_chat_history', { receiver_id: selectedContact.id });
        }
    }, [socket, selectedContact]);

    useEffect(() => {
        // Прокручування до останнього повідомлення
        if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages]);

    const handleContactSelect = (contact) => {
        setSelectedContact(contact);
    };

    const handleSendMessage = (e) => {
        e.preventDefault();

        if (!newMessage.trim() || !selectedContact) return;

        socket.emit('send_message', {
            receiver_id: selectedContact.id,
            content: newMessage
        });

        setNewMessage('');
    };

    if (loading) {
        return <div className="loading">Завантаження чату...</div>;
    }

    return (
        <div className="chat-page">
            <div className="container">
                <h1 className="page-title">Чат</h1>

                <div className="chat-container">
                    <div className="chat-sidebar">
                        <h3>Контакти</h3>

                        {contacts.length === 0 ? (
                            <p className="no-contacts">Контактів не знайдено</p>
                        ) : (
                            <ul className="contacts-list">
                                {contacts.map(contact => (
                                    <li
                                        key={contact.id}
                                        className={`contact-item ${selectedContact && selectedContact.id === contact.id ? 'active' : ''}`}
                                        onClick={() => handleContactSelect(contact)}
                                    >
                                        <div className="contact-info">
                                            <h4 className="contact-name">{contact.name}</h4>
                                            <p className="contact-email">{contact.email}</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <div className="chat-main">
                        {!selectedContact ? (
                            <div className="no-contact-selected">
                                <p>Виберіть контакт для початку чату</p>
                            </div>
                        ) : (
                            <>
                                <div className="chat-header">
                                    <h3>{selectedContact.name}</h3>
                                </div>

                                <div className="chat-messages">
                                    {messages.length === 0 ? (
                                        <div className="no-messages">
                                            <p>Немає повідомлень. Почніть розмову!</p>
                                        </div>
                                    ) : (
                                        messages.map(message => (
                                            <div
                                                key={message.id}
                                                className={`message ${message.sender_id === user.id ? 'own-message' : 'other-message'}`}
                                            >
                                                <div className="message-content">
                                                    {message.content}
                                                </div>
                                                <div className="message-info">
                                                    <span className="message-time">
                                                        {new Date(message.created_at).toLocaleTimeString('uk-UA')}
                                                    </span>
                                                    {message.sender_id === user.id && (
                                                        <span className="message-status">
                                                            {message.read ? '✓✓' : '✓'}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                    <div ref={messagesEndRef} />
                                </div>

                                <form className="chat-form" onSubmit={handleSendMessage}>
                                    <input
                                        type="text"
                                        placeholder="Введіть повідомлення..."
                                        value={newMessage}
                                        onChange={(e) => setNewMessage(e.target.value)}
                                    />
                                    <button type="submit" className="btn btn-primary">Надіслати</button>
                                </form>
                            </>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

// Компонент AdminProducts
function AdminProducts() {
    const { token } = useAuth();
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentProduct, setCurrentProduct] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        price: '',
        image: '',
        category_id: '',
        in_stock: true
    });

    useEffect(() => {
        // Завантаження категорій
        fetch(`${API_URL}/categories`)
            .then(response => response.json())
            .then(data => setCategories(data))
            .catch(error => console.error('Помилка при завантаженні категорій:', error));

        // Завантаження товарів
        fetchProducts();
    }, [token]);

    const fetchProducts = () => {
        setLoading(true);

        fetch(`${API_URL}/products`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(response => response.json())
            .then(data => {
                setProducts(data);
                setLoading(false);
            })
            .catch(error => {
                console.error('Помилка при завантаженні товарів:', error);
                setLoading(false);
            });
    };

    const openModal = (product = null) => {
        if (product) {
            // Редагування існуючого товару
            setCurrentProduct(product);
            setFormData({
                name: product.name,
                description: product.description || '',
                price: product.price.toString(),
                image: product.image || '',
                category_id: product.category_id || '',
                in_stock: product.in_stock
            });
        } else {
            // Створення нового товару
            setCurrentProduct(null);
            setFormData({
                name: '',
                description: '',
                price: '',
                image: '',
                category_id: '',
                in_stock: true
            });
        }

        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
    };

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;

        setFormData({
            ...formData,
            [name]: type === 'checkbox' ? checked : value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Валідація форми
        if (!formData.name || !formData.price) {
            alert('Назва та ціна є обов\'язковими полями');
            return;
        }

        try {
            const method = currentProduct ? 'PUT' : 'POST';
            const url = currentProduct
                ? `${API_URL}/products/${currentProduct.id}`
                : `${API_URL}/products`;

            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    ...formData,
                    price: parseFloat(formData.price)
                })
            });

            if (response.ok) {
                fetchProducts();
                closeModal();
            } else {
                const data = await response.json();
                throw new Error(data.message || 'Помилка при збереженні товару');
            }
        } catch (error) {
            alert(error.message);
        }
    };

    const handleDelete = async (productId) => {
        if (!window.confirm('Ви впевнені, що хочете видалити цей товар?')) {
            return;
        }

        try {
            const response = await fetch(`${API_URL}/products/${productId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                fetchProducts();
            } else {
                const data = await response.json();
                throw new Error(data.message || 'Помилка при видаленні товару');
            }
        } catch (error) {
            alert(error.message);
        }
    };

    return (
        <div className="admin-products-page">
            <div className="container">
                <div className="admin-header">
                    <h1 className="page-title">Управління товарами</h1>
                    <button className="btn btn-primary" onClick={() => openModal()}>
                        Додати товар
                    </button>
                </div>

                {loading ? (
                    <div className="loading">Завантаження товарів...</div>
                ) : products.length === 0 ? (
                    <div className="no-items">Товари не знайдено</div>
                ) : (
                    <div className="admin-table-container">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Зображення</th>
                                    <th>Назва</th>
                                    <th>Категорія</th>
                                    <th>Ціна</th>
                                    <th>Наявність</th>
                                    <th>Дії</th>
                                </tr>
                            </thead>
                            <tbody>
                                {products.map(product => (
                                    <tr key={product.id}>
                                        <td>{product.id}</td>
                                        <td>
                                            <img
                                                src={product.image || 'https://via.placeholder.com/50'}
                                                alt={product.name}
                                                className="table-image"
                                            />
                                        </td>
                                        <td>{product.name}</td>
                                        <td>{product.category_name}</td>
                                        <td>{product.price.toFixed(2)} грн</td>
                                        <td>
                                            <span className={`status ${product.in_stock ? 'status-active' : 'status-inactive'}`}>
                                                {product.in_stock ? 'В наявності' : 'Немає в наявності'}
                                            </span>
                                        </td>
                                        <td>
                                            <div className="table-actions">
                                                <button
                                                    className="btn btn-sm btn-edit"
                                                    onClick={() => openModal(product)}
                                                >
                                                    Редагувати
                                                </button>
                                                <button
                                                    className="btn btn-sm btn-delete"
                                                    onClick={() => handleDelete(product.id)}
                                                >
                                                    Видалити
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {isModalOpen && (
                    <div className="modal">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h2>{currentProduct ? 'Редагувати товар' : 'Додати товар'}</h2>
                                <button className="close-btn" onClick={closeModal}>&times;</button>
                            </div>

                            <form className="product-form" onSubmit={handleSubmit}>
                                <div className="form-group">
                                    <label htmlFor="name">Назва</label>
                                    <input
                                        type="text"
                                        id="name"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="description">Опис</label>
                                    <textarea
                                        id="description"
                                        name="description"
                                        value={formData.description}
                                        onChange={handleChange}
                                        rows="4"
                                    ></textarea>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="price">Ціна</label>
                                    <input
                                        type="number"
                                        id="price"
                                        name="price"
                                        value={formData.price}
                                        onChange={handleChange}
                                        step="0.01"
                                        min="0"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="image">URL зображення</label>
                                    <input
                                        type="text"
                                        id="image"
                                        name="image"
                                        value={formData.image}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="category_id">Категорія</label>
                                    <select
                                        id="category_id"
                                        name="category_id"
                                        value={formData.category_id}
                                        onChange={handleChange}
                                    >
                                        <option value="">Виберіть категорію</option>
                                        {categories.map(category => (
                                            <option key={category.id} value={category.id}>
                                                {category.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="form-check">
                                    <input
                                        type="checkbox"
                                        id="in_stock"
                                        name="in_stock"
                                        checked={formData.in_stock}
                                        onChange={handleChange}
                                    />
                                    <label htmlFor="in_stock">В наявності</label>
                                </div>

                                <div className="form-actions">
                                    <button type="button" className="btn btn-secondary" onClick={closeModal}>
                                        Скасувати
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        {currentProduct ? 'Оновити' : 'Створити'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// Компонент AdminCategories
function AdminCategories() {
    const { token } = useAuth();
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentCategory, setCurrentCategory] = useState(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        image: ''
    });

    useEffect(() => {
        fetchCategories();
    }, [token]);

    const fetchCategories = () => {
        setLoading(true);

        fetch(`${API_URL}/categories`)
            .then(response => response.json())
            .then(data => {
                setCategories(data);
                setLoading(false);
            })
            .catch(error => {
                console.error('Помилка при завантаженні категорій:', error);
                setLoading(false);
            });
    };

    const openModal = (category = null) => {
        if (category) {
            // Редагування існуючої категорії
            setCurrentCategory(category);
            setFormData({
                name: category.name,
                description: category.description || '',
                image: category.image || ''
            });
        } else {
            // Створення нової категорії
            setCurrentCategory(null);
            setFormData({
                name: '',
                description: '',
                image: ''
            });
        }

        setIsModalOpen(true);
    };

    const closeModal = () => {
        setIsModalOpen(false);
    };

    const handleChange = (e) => {
        setFormData({
            ...formData,
            [e.target.name]: e.target.value
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Валідація форми
        if (!formData.name) {
            alert('Назва є обов\'язковим полем');
            return;
        }

        try {
            const method = currentCategory ? 'PUT' : 'POST';
            const url = currentCategory
                ? `${API_URL}/categories/${currentCategory.id}`
                : `${API_URL}/categories`;

            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify(formData)
            });

            if (response.ok) {
                fetchCategories();
                closeModal();
            } else {
                const data = await response.json();
                throw new Error(data.message || 'Помилка при збереженні категорії');
            }
        } catch (error) {
            alert(error.message);
        }
    };

    const handleDelete = async (categoryId) => {
        if (!window.confirm('Ви впевнені, що хочете видалити цю категорію? Усі пов\'язані товари втратять зв\'язок з категорією.')) {
            return;
        }

        try {
            const response = await fetch(`${API_URL}/categories/${categoryId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                fetchCategories();
            } else {
                const data = await response.json();
                throw new Error(data.message || 'Помилка при видаленні категорії');
            }
        } catch (error) {
            alert(error.message);
        }
    };

    return (
        <div className="admin-categories-page">
            <div className="container">
                <div className="admin-header">
                    <h1 className="page-title">Управління категоріями</h1>
                    <button className="btn btn-primary" onClick={() => openModal()}>
                        Додати категорію
                    </button>
                </div>

                {loading ? (
                    <div className="loading">Завантаження категорій...</div>
                ) : categories.length === 0 ? (
                    <div className="no-items">Категорії не знайдено</div>
                ) : (
                    <div className="admin-table-container">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Зображення</th>
                                    <th>Назва</th>
                                    <th>Опис</th>
                                    <th>Дії</th>
                                </tr>
                            </thead>
                            <tbody>
                                {categories.map(category => (
                                    <tr key={category.id}>
                                        <td>{category.id}</td>
                                        <td>
                                            <img
                                                src={category.image || 'https://via.placeholder.com/50'}
                                                alt={category.name}
                                                className="table-image"
                                            />
                                        </td>
                                        <td>{category.name}</td>
                                        <td>{category.description || 'Без опису'}</td>
                                        <td>
                                            <div className="table-actions">
                                                <button
                                                    className="btn btn-sm btn-edit"
                                                    onClick={() => openModal(category)}
                                                >
                                                    Редагувати
                                                </button>
                                                <button
                                                    className="btn btn-sm btn-delete"
                                                    onClick={() => handleDelete(category.id)}
                                                >
                                                    Видалити
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {isModalOpen && (
                    <div className="modal">
                        <div className="modal-content">
                            <div className="modal-header">
                                <h2>{currentCategory ? 'Редагувати категорію' : 'Додати категорію'}</h2>
                                <button className="close-btn" onClick={closeModal}>&times;</button>
                            </div>

                            <form className="category-form" onSubmit={handleSubmit}>
                                <div className="form-group">
                                    <label htmlFor="name">Назва</label>
                                    <input
                                        type="text"
                                        id="name"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="description">Опис</label>
                                    <textarea
                                        id="description"
                                        name="description"
                                        value={formData.description}
                                        onChange={handleChange}
                                        rows="4"
                                    ></textarea>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="image">URL зображення</label>
                                    <input
                                        type="text"
                                        id="image"
                                        name="image"
                                        value={formData.image}
                                        onChange={handleChange}
                                    />
                                </div>

                                <div className="form-actions">
                                    <button type="button" className="btn btn-secondary" onClick={closeModal}>
                                        Скасувати
                                    </button>
                                    <button type="submit" className="btn btn-primary">
                                        {currentCategory ? 'Оновити' : 'Створити'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// Компонент AdminUsers
function AdminUsers() {
    const { token } = useAuth();
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchUsers();
    }, [token]);

    const fetchUsers = () => {
        setLoading(true);

        fetch(`${API_URL}/users`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        })
            .then(response => response.json())
            .then(data => {
                setUsers(data);
                setLoading(false);
            })
            .catch(error => {
                console.error('Помилка при завантаженні користувачів:', error);
                setLoading(false);
            });
    };

    const handleDelete = async (userId) => {
        if (!window.confirm('Ви впевнені, що хочете видалити цього користувача? Усі пов\'язані замовлення будуть збережені, але стануть анонімними.')) {
            return;
        }

        try {
            const response = await fetch(`${API_URL}/users/${userId}`, {
                method: 'DELETE',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });

            if (response.ok) {
                fetchUsers();
            } else {
                const data = await response.json();
                throw new Error(data.message || 'Помилка при видаленні користувача');
            }
        } catch (error) {
            alert(error.message);
        }
    };

    return (
        <div className="admin-users-page">
            <div className="container">
                <h1 className="page-title">Управління користувачами</h1>

                {loading ? (
                    <div className="loading">Завантаження користувачів...</div>
                ) : users.length === 0 ? (
                    <div className="no-items">Користувачів не знайдено</div>
                ) : (
                    <div className="admin-table-container">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>ID</th>
                                    <th>Ім'я</th>
                                    <th>Email</th>
                                    <th>Телефон</th>
                                    <th>Адреса</th>
                                    <th>Дата реєстрації</th>
                                    <th>Дії</th>
                                </tr>
                            </thead>
                            <tbody>
                                {users.map(user => (
                                    <tr key={user.id}>
                                        <td>{user.id}</td>
                                        <td>{user.name}</td>
                                        <td>{user.email}</td>
                                        <td>{user.phone || 'Не вказано'}</td>
                                        <td>{user.address || 'Не вказано'}</td>
                                        <td>{new Date(user.created_at).toLocaleString('uk-UA')}</td>
                                        <td>
                                            <div className="table-actions">
                                                <button
                                                    className="btn btn-sm btn-delete"
                                                    onClick={() => handleDelete(user.id)}
                                                >
                                                    Видалити
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}

// Компонент NotFound
function NotFound() {
    return (
        <div className="not-found-page">
            <div className="container">
                <h1>404</h1>
                <h2>Сторінку не знайдено</h2>
                <p>Сторінка, яку ви шукаєте, не існує або була переміщена</p>
                <Link to="/" className="btn btn-primary">На головну</Link>
            </div>
        </div>
    );
}

// Рендеринг додатку в DOM
ReactDOM.createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);