const STORAGE_KEY = 'finanze-personali-data';
const state = {
  expenses: [],
  accounts: [],
  cards: [],
  lastLogin: null,
};

const elements = {
  tabs: document.querySelectorAll('.tab'),
  tabButtons: document.querySelectorAll('.tab-button'),
  lastLogin: document.getElementById('last-login'),
  expenseForm: document.getElementById('expense-form'),
  expenseList: document.getElementById('expense-list'),
  expenseEmpty: document.getElementById('expense-empty'),
  expenseFilterCategory: document.getElementById('expense-filter-category'),
  expenseFilterMonth: document.getElementById('expense-filter-month'),
  monthlyExpenses: document.getElementById('monthly-expenses'),
  expenseCount: document.getElementById('expense-count'),
  chartMonth: document.getElementById('chart-month'),
  chartEmpty: document.getElementById('chart-empty'),
  accountsForm: document.getElementById('account-form'),
  accountList: document.getElementById('account-list'),
  accountEmpty: document.getElementById('account-empty'),
  accountsTotal: document.getElementById('accounts-total'),
  accountsCount: document.getElementById('accounts-count'),
  cardsForm: document.getElementById('card-form'),
  cardList: document.getElementById('card-list'),
  cardEmpty: document.getElementById('card-empty'),
  cardsCount: document.getElementById('cards-count'),
  currentYear: document.getElementById('current-year'),
};

let chartInstance = null;

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return;

  try {
    const parsed = JSON.parse(raw);
    Object.assign(state, parsed);
  } catch (err) {
    console.error('Errore nel caricamento dei dati salvati', err);
  }
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function formatCurrency(value) {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
  }).format(Number(value) || 0);
}

function formatDate(dateStr) {
  const date = new Date(dateStr);
  return date.toLocaleDateString('it-IT', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatMonth(monthStr) {
  if (!monthStr) return '';
  const [year, month] = monthStr.split('-');
  const date = new Date(Number(year), Number(month) - 1);
  return date.toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
}

function maskIban(iban) {
  if (!iban) return '';
  const trimmed = iban.replace(/\s+/g, '');
  return `${trimmed.slice(0, 4)} •••• •••• •••• ${trimmed.slice(-4)}`;
}

function maskCard(number) {
  if (!number) return '';
  const digits = number.replace(/\D+/g, '');
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').replace(/\d(?=\d{4})/g, '•');
}

function updateTabs(targetId) {
  elements.tabs.forEach((tab) => tab.classList.toggle('active', tab.id === targetId));
  elements.tabButtons.forEach((btn) => btn.classList.toggle('active', btn.dataset.target === targetId));
}

function updateFilterOptions() {
  const categoryValue = elements.expenseFilterCategory.value;
  const monthValue = elements.expenseFilterMonth.value;
  const chartValue = elements.chartMonth.value;

  const categories = Array.from(new Set(state.expenses.map((e) => e.category)));
  elements.expenseFilterCategory.innerHTML = '<option value="">Tutte le categorie</option>';
  categories.forEach((category) => {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    elements.expenseFilterCategory.appendChild(option);
  });
  if (categories.includes(categoryValue)) {
    elements.expenseFilterCategory.value = categoryValue;
  }

  const months = Array.from(new Set(state.expenses.map((e) => e.date.slice(0, 7)))).sort().reverse();
  const monthSelects = [elements.expenseFilterMonth, elements.chartMonth];
  monthSelects.forEach((select) => {
    const previous = select === elements.chartMonth ? chartValue : monthValue;
    select.innerHTML = '<option value="">Tutti i mesi</option>';
    months.forEach((month) => {
      const option = document.createElement('option');
      option.value = month;
      option.textContent = formatMonth(month);
      select.appendChild(option);
    });
    if (months.includes(previous)) {
      select.value = previous;
    }
  });
}

function calculateMonthlyExpenses() {
  const now = new Date();
  const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const inMonth = state.expenses.filter((expense) => expense.date.startsWith(monthKey));
  const total = inMonth.reduce((sum, expense) => sum + Number(expense.amount), 0);
  return { total, count: inMonth.length };
}

function renderExpenses() {
  const categoryFilter = elements.expenseFilterCategory.value;
  const monthFilter = elements.expenseFilterMonth.value;

  const filtered = state.expenses.filter((expense) => {
    const matchesCategory = categoryFilter ? expense.category === categoryFilter : true;
    const matchesMonth = monthFilter ? expense.date.startsWith(monthFilter) : true;
    return matchesCategory && matchesMonth;
  });

  elements.expenseList.innerHTML = '';
  filtered.forEach((expense) => {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `
      <div class="meta">
        <span>${expense.description}</span>
        <small>${formatDate(expense.date)}</small>
      </div>
      <div class="tag">${expense.category}${expense.recurring ? ' · Ricorrente' : ''}</div>
      <div class="amount">${formatCurrency(expense.amount)}</div>
    `;
    elements.expenseList.appendChild(li);
  });

  elements.expenseEmpty.style.display = filtered.length ? 'none' : 'block';

  const totalThisMonth = calculateMonthlyExpenses();
  elements.monthlyExpenses.textContent = formatCurrency(totalThisMonth.total);
  elements.expenseCount.textContent = `${totalThisMonth.count} transazioni`;

  updateChart();
}

function renderAccounts() {
  elements.accountList.innerHTML = '';
  let total = 0;
  state.accounts.forEach((account) => {
    total += Number(account.balance) || 0;
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `
      <div class="meta">
        <span>${account.name}</span>
        <small>${maskIban(account.iban)}</small>
      </div>
      <div class="amount">${formatCurrency(account.balance)}</div>
    `;
    elements.accountList.appendChild(li);
  });

  elements.accountsTotal.textContent = formatCurrency(total);
  elements.accountsCount.textContent = `${state.accounts.length} conti`;
  elements.accountEmpty.style.display = state.accounts.length ? 'none' : 'block';
}

function renderCards() {
  elements.cardList.innerHTML = '';
  state.cards.forEach((card) => {
    const li = document.createElement('li');
    li.className = 'item';
    li.innerHTML = `
      <div class="meta">
        <span>${card.holder}</span>
        <small>${card.type} · Scadenza ${formatMonth(card.expiry)}</small>
      </div>
      <div class="amount">${maskCard(card.number)}</div>
    `;
    elements.cardList.appendChild(li);
  });

  elements.cardsCount.textContent = `${state.cards.length}`;
  elements.cardEmpty.style.display = state.cards.length ? 'none' : 'block';
}

function updateChart() {
  const selectedMonth = elements.chartMonth.value;
  const data = state.expenses.filter((expense) => (selectedMonth ? expense.date.startsWith(selectedMonth) : true));

  if (!data.length) {
    elements.chartEmpty.style.display = 'block';
    if (chartInstance) {
      chartInstance.destroy();
      chartInstance = null;
    }
    return;
  }

  elements.chartEmpty.style.display = 'none';
  const categories = {};
  data.forEach((expense) => {
    categories[expense.category] = (categories[expense.category] || 0) + Number(expense.amount);
  });

  const ctx = document.getElementById('expense-chart').getContext('2d');
  const dataset = {
    labels: Object.keys(categories),
    datasets: [
      {
        data: Object.values(categories),
        backgroundColor: ['#615ef0', '#ffb74d', '#66bb6a', '#29b6f6', '#ab47bc', '#ffa726'],
        borderWidth: 0,
        hoverOffset: 10,
      },
    ],
  };

  if (chartInstance) {
    chartInstance.data = dataset;
    chartInstance.update();
  } else {
    chartInstance = new Chart(ctx, {
      type: 'doughnut',
      data: dataset,
      options: {
        plugins: {
          legend: {
            position: 'bottom',
            labels: {
              font: {
                family: 'Poppins',
              },
            },
          },
        },
      },
    });
  }
}

function handleExpenseSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.target);
  const newExpense = {
    id: crypto.randomUUID(),
    description: formData.get('description'),
    amount: parseFloat(formData.get('amount')),
    date: formData.get('date'),
    category: formData.get('category'),
    recurring: formData.get('recurring') === 'on',
  };
  state.expenses.unshift(newExpense);
  persistState();
  event.target.reset();
  updateFilterOptions();
  renderExpenses();
}

function handleAccountSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.target);
  const newAccount = {
    id: crypto.randomUUID(),
    name: formData.get('name'),
    iban: formData.get('iban').toUpperCase(),
    balance: parseFloat(formData.get('balance')),
  };
  state.accounts.unshift(newAccount);
  persistState();
  event.target.reset();
  renderAccounts();
}

function handleCardSubmit(event) {
  event.preventDefault();
  const formData = new FormData(event.target);
  const newCard = {
    id: crypto.randomUUID(),
    holder: formData.get('holder'),
    number: formData.get('number'),
    expiry: formData.get('expiry'),
    type: formData.get('type'),
  };
  state.cards.unshift(newCard);
  persistState();
  event.target.reset();
  renderCards();
}

function initTabNavigation() {
  elements.tabButtons.forEach((button) => {
    button.addEventListener('click', () => updateTabs(button.dataset.target));
  });
}

function initFilters() {
  elements.expenseFilterCategory.addEventListener('change', renderExpenses);
  elements.expenseFilterMonth.addEventListener('change', renderExpenses);
  elements.chartMonth.addEventListener('change', updateChart);
}

function initFooter() {
  elements.currentYear.textContent = new Date().getFullYear();
  const now = new Date();
  if (state.lastLogin) {
    elements.lastLogin.textContent = new Date(state.lastLogin).toLocaleString('it-IT');
  } else {
    elements.lastLogin.textContent = 'Primo accesso';
  }
  state.lastLogin = now.toISOString();
  persistState();
}

function initApp() {
  loadState();
  initTabNavigation();
  initFilters();
  updateFilterOptions();
  renderExpenses();
  renderAccounts();
  renderCards();
  initFooter();
}

document.addEventListener('DOMContentLoaded', () => {
  initApp();
  elements.expenseForm.addEventListener('submit', handleExpenseSubmit);
  elements.accountsForm.addEventListener('submit', handleAccountSubmit);
  elements.cardsForm.addEventListener('submit', handleCardSubmit);
});
