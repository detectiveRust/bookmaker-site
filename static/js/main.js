// Основной JavaScript файл

document.addEventListener('DOMContentLoaded', function() {
    // Инициализация всех компонентов
    initTheme();
    initBalanceUpdates();
    initMatchTimers();
    initCoefficientUpdates();
    initBetForms();
    initNotifications();
    initMobileMenu();
    initLiveUpdates();
});

// Тема оформления
function initTheme() {
    const themeToggle = document.getElementById('themeToggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', function() {
            document.body.classList.toggle('dark-theme');
            localStorage.setItem('theme', document.body.classList.contains('dark-theme') ? 'dark' : 'light');
        });
    }
    
    // Восстановление темы
    const savedTheme = localStorage.getItem('theme') || 'dark';
    if (savedTheme === 'dark') {
        document.body.classList.add('dark-theme');
    }
}

// Обновление баланса
function initBalanceUpdates() {
    // Обновление баланса каждые 30 секунд
    if (document.querySelector('.user-balance')) {
        setInterval(updateUserBalance, 30000);
    }
}

async function updateUserBalance() {
    try {
        const response = await fetch('/users/api/balance/');
        if (response.ok) {
            const data = await response.json();
            document.querySelectorAll('.user-balance').forEach(el => {
                el.textContent = `${parseFloat(data.balance).toFixed(2)} ₽`;
            });
        }
    } catch (error) {
        console.error('Ошибка обновления баланса:', error);
    }
}

// Таймеры матчей
function initMatchTimers() {
    const timers = document.querySelectorAll('.match-timer');
    timers.forEach(timer => {
        const endTime = new Date(timer.dataset.endTime).getTime();
        updateTimer(timer, endTime);
        setInterval(() => updateTimer(timer, endTime), 1000);
    });
}

function updateTimer(timerElement, endTime) {
    const now = new Date().getTime();
    const distance = endTime - now;
    
    if (distance < 0) {
        timerElement.textContent = 'Матч завершен';
        timerElement.classList.add('text-danger');
        return;
    }
    
    const hours = Math.floor((distance % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const minutes = Math.floor((distance % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((distance % (1000 * 60)) / 1000);
    
    timerElement.textContent = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    
    // Изменение цвета при приближении к концу
    if (hours === 0 && minutes < 5) {
        timerElement.classList.add('text-warning');
    }
    if (hours === 0 && minutes < 1) {
        timerElement.classList.add('text-danger', 'blink');
    }
}

// Обновление коэффициентов
function initCoefficientUpdates() {
    // Обновление коэффициентов каждые 10 секунд для live матчей
    const liveMatches = document.querySelectorAll('.match-card.live');
    if (liveMatches.length > 0) {
        setInterval(updateLiveOdds, 10000);
    }
}

async function updateLiveOdds() {
    try {
        const response = await fetch('/matches/api/live-odds/');
        if (response.ok) {
            const data = await response.json();
            data.odds.forEach(odd => {
                const element = document.getElementById(`odd-${odd.match_id}-${odd.type}`);
                if (element) {
                    const oldValue = parseFloat(element.textContent);
                    const newValue = parseFloat(odd.value);
                    
                    // Анимация изменения
                    if (newValue > oldValue) {
                        element.classList.add('text-success');
                        setTimeout(() => element.classList.remove('text-success'), 1000);
                    } else if (newValue < oldValue) {
                        element.classList.add('text-danger');
                        setTimeout(() => element.classList.remove('text-danger'), 1000);
                    }
                    
                    element.textContent = newValue.toFixed(2);
                }
            });
        }
    } catch (error) {
        console.error('Ошибка обновления коэффициентов:', error);
    }
}

// Формы ставок
function initBetForms() {
    const betForms = document.querySelectorAll('.bet-form');
    betForms.forEach(form => {
        form.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const formData = new FormData(this);
            const submitBtn = this.querySelector('button[type="submit"]');
            const originalText = submitBtn.textContent;
            
            submitBtn.disabled = true;
            submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> Обработка...';
            
            try {
                const response = await fetch(this.action, {
                    method: 'POST',
                    body: formData,
                    headers: {
                        'X-Requested-With': 'XMLHttpRequest'
                    }
                });
                
                const result = await response.json();
                
                if (result.success) {
                    showNotification('Ставка размещена успешно!', 'success');
                    
                    // Обновление баланса
                    document.querySelectorAll('.user-balance').forEach(el => {
                        el.textContent = `${parseFloat(result.new_balance).toFixed(2)} ₽`;
                    });
                    
                    // Перенаправление на страницу успеха
                    setTimeout(() => {
                        window.location.href = `/bets/success/${result.bet_id}/`;
                    }, 1500);
                } else {
                    showNotification(result.error || 'Ошибка при размещении ставки', 'danger');
                    submitBtn.disabled = false;
                    submitBtn.textContent = originalText;
                }
            } catch (error) {
                showNotification('Ошибка сети. Попробуйте еще раз.', 'danger');
                submitBtn.disabled = false;
                submitBtn.textContent = originalText;
            }
        });
        
        // Обновление потенциального выигрыша
        const amountInput = form.querySelector('input[name="amount"]');
        const coefficientElement = form.querySelector('.selected-coefficient');
        
        if (amountInput && coefficientElement) {
            const updatePotentialWin = () => {
                const amount = parseFloat(amountInput.value) || 0;
                const coefficient = parseFloat(coefficientElement.dataset.coefficient) || 1;
                const potentialWin = (amount * coefficient).toFixed(2);
                
                const winElement = form.querySelector('.potential-win');
                if (winElement) {
                    winElement.textContent = `${potentialWin} ₽`;
                }
            };
            
            amountInput.addEventListener('input', updatePotentialWin);
            updatePotentialWin();
        }
    });
    
    // Выбор коэффициента
    document.querySelectorAll('.coefficient-badge').forEach(badge => {
        badge.addEventListener('click', function() {
            // Снимаем выделение со всех коэффициентов
            document.querySelectorAll('.coefficient-badge').forEach(b => {
                b.classList.remove('selected');
            });
            
            // Выделяем выбранный коэффициент
            this.classList.add('selected');
            
            // Обновляем скрытое поле формы
            const betType = this.dataset.betType;
            const coefficient = this.dataset.coefficient;
            
            document.querySelectorAll('input[name="bet_type"]').forEach(input => {
                if (input.value === betType) {
                    input.checked = true;
                }
            });
            
            // Обновляем отображение потенциального выигрыша
            const coefficientElement = document.querySelector('.selected-coefficient');
            if (coefficientElement) {
                coefficientElement.textContent = coefficient;
                coefficientElement.dataset.coefficient = coefficient;
                
                const amountInput = document.querySelector('input[name="amount"]');
                if (amountInput && amountInput.value) {
                    const potentialWin = (parseFloat(amountInput.value) * parseFloat(coefficient)).toFixed(2);
                    const winElement = document.querySelector('.potential-win');
                    if (winElement) {
                        winElement.textContent = `${potentialWin} ₽`;
                    }
                }
            }
        });
    });
}

// Уведомления
function initNotifications() {
    // Показ всплывающих уведомлений
    window.showNotification = function(message, type = 'info') {
        const notification = document.createElement('div');
        notification.className = `alert alert-${type} alert-dismissible fade show position-fixed`;
        notification.style.cssText = `
            top: 20px;
            right: 20px;
            z-index: 9999;
            min-width: 300px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.3);
        `;
        
        notification.innerHTML = `
            ${message}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        `;
        
        document.body.appendChild(notification);
        
        // Автоматическое скрытие через 5 секунд
        setTimeout(() => {
            if (notification.parentNode) {
                notification.remove();
            }
        }, 5000);
    };
    
    // Показ сообщений из Django
    const messages = document.querySelectorAll('.alert');
    messages.forEach(message => {
        setTimeout(() => {
            const bsAlert = new bootstrap.Alert(message);
            bsAlert.close();
        }, 5000);
    });
}

// Мобильное меню
function initMobileMenu() {
    const menuToggles = document.querySelectorAll('[data-bs-toggle="collapse"]');
    menuToggles.forEach(toggle => {
        toggle.addEventListener('click', function() {
            const target = document.querySelector(this.dataset.bsTarget);
            if (target) {
                target.classList.toggle('show');
            }
        });
    });
}

// Live обновления
function initLiveUpdates() {
    // WebSocket подключение для live обновлений
    if (window.location.pathname.includes('live')) {
        connectWebSocket();
    }
    
    // Автоматическое обновление live матчей каждые 5 секунд
    const liveSection = document.getElementById('live-matches-section');
    if (liveSection) {
        setInterval(updateLiveMatches, 5000);
    }
}

function connectWebSocket() {
    // В реальном проекте здесь будет WebSocket подключение
    console.log('WebSocket подключение для live обновлений');
}

async function updateLiveMatches() {
    try {
        const response = await fetch('/matches/api/live-matches/');
        if (response.ok) {
            const data = await response.json();
            // Обновление DOM с новыми данными live матчей
            // (реализация зависит от структуры вашего шаблона)
        }
    } catch (error) {
        console.error('Ошибка обновления live матчей:', error);
    }
}

// Вспомогательные функции
function formatNumber(num) {
    return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    });
}

// Копирование в буфер обмена
function copyToClipboard(text) {
    navigator.clipboard.writeText(text).then(() => {
        showNotification('Скопировано в буфер обмена', 'success');
    }).catch(err => {
        showNotification('Ошибка копирования', 'danger');
    });
}

// Подтверждение действий
function confirmAction(message, callback) {
    if (confirm(message)) {
        callback();
    }
}

// Загрузка данных с индикатором
async function fetchWithLoading(url, options = {}) {
    const loading = document.createElement('div');
    loading.className = 'loading-overlay';
    loading.innerHTML = '<div class="loading-spinner"></div>';
    document.body.appendChild(loading);
    
    try {
        const response = await fetch(url, options);
        return await response.json();
    } finally {
        loading.remove();
    }
}

// Инициализация tooltips Bootstrap
const tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'));
tooltipTriggerList.map(function (tooltipTriggerEl) {
    return new bootstrap.Tooltip(tooltipTriggerEl);
});

// Инициализация popovers Bootstrap
const popoverTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="popover"]'));
popoverTriggerList.map(function (popoverTriggerEl) {
    return new bootstrap.Popover(popoverTriggerEl);
});