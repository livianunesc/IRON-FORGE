import { selectedConfiguration, selectedConfigurationLogo } from './configurator.js';

const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

const header = document.querySelector('.site-header');
const menu = header.querySelector('.menu-toggle');
const navigation = header.querySelector('#site-nav');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  header.classList.toggle('menu-open', open);
}

menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));
navigation.addEventListener('click', (event) => {
  if (event.target.closest('a')) setMenu(false);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menu.focus();
  }
});
header.classList.add('js-menu');
menu.hidden = false;

const filters = [...document.querySelectorAll('.catalog-filters [data-filter]')];
const products = [...document.querySelectorAll('.product[data-category]')];
const catalogCount = document.querySelector('#catalog-count');

function filterProducts(active) {
  let visible = 0;
  for (const product of products) {
    product.hidden = active.dataset.filter !== 'todos' && product.dataset.category !== active.dataset.filter;
    if (!product.hidden) visible += 1;
  }
  for (const button of filters) {
    button.classList.toggle('active', button === active);
    button.setAttribute('aria-pressed', String(button === active));
  }
  catalogCount.textContent = visible === 1 ? '1 família de equipamentos' : `${visible} famílias de equipamentos`;
}

const allProducts = filters.find((button) => button.dataset.filter === 'todos');
if (allProducts) {
  filterProducts(allProducts);
  allProducts.closest('.catalog-filters').hidden = false;
}
for (const button of filters) {
  button.addEventListener('click', () => filterProducts(button));
}

const form = document.querySelector('#quote-form');
const nameField = form.elements.namedItem('name');
const interest = form.elements.namedItem('interest');
const profile = form.elements.namedItem('profile');
const submit = form.querySelector('button[type="submit"]');
const projectPanel = document.querySelector('#quote-project');
const projectSummary = projectPanel.querySelector('[data-project-summary]');
const projectLogo = projectPanel.querySelector('[data-project-logo]');
const result = document.querySelector('#form-result');
let project = '';

function clearResult() {
  result.hidden = true;
  result.replaceChildren();
}

function setProject(value, logo = null) {
  project = value;
  projectSummary.textContent = value;
  projectPanel.hidden = !value;
  projectLogo.hidden = !logo;
  if (logo) {
    projectLogo.href = logo.url;
    projectLogo.download = logo.name;
  } else {
    projectLogo.removeAttribute('href');
  }
  clearResult();
}

document.querySelector('#config-quote').addEventListener('click', () => {
  setProject(selectedConfiguration(), selectedConfigurationLogo());
});
document.querySelector('#config-reset').addEventListener('click', () => setProject(''));
projectPanel.querySelector('[data-project-remove]').addEventListener('click', () => {
  setProject('');
  interest.focus();
});

interest.addEventListener('change', () => setProject(''));
nameField.addEventListener('input', () => nameField.setCustomValidity(''));
form.addEventListener('input', clearResult);

function connectQuoteLinks(selector, field, applySelection) {
  for (const link of document.querySelectorAll(selector)) {
    link.addEventListener('click', (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      applySelection(link);
      field.focus({ preventScroll: true });
    });
  }
}

connectQuoteLinks('[data-product]', interest, (link) => {
  interest.value = link.dataset.product;
  setProject('');
});
connectQuoteLinks('[data-profile]', profile, (link) => {
  profile.value = link.dataset.profile;
  clearResult();
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const fields = new FormData(form);
  const name = fields.get('name').trim();
  if (!name) {
    nameField.setCustomValidity('Informe seu nome.');
    nameField.reportValidity();
    return;
  }

  const lines = [
    ['Nome', name],
    ['E-mail', fields.get('email').trim()],
    ['Interesse', fields.get('interest')],
    ['Tipo de espaço', fields.get('profile')],
    ['Cidade/UF', fields.get('city').trim()],
    ['Detalhes', fields.get('details').trim()],
    ['Projeto do simulador', project],
  ];
  const summary = lines
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');

  const message = document.createElement('p');
  message.textContent = 'Seu resumo está pronto para copiar e compartilhar pelo canal comercial de sua preferência.';

  const text = document.createElement('textarea');
  text.readOnly = true;
  text.rows = 7;
  text.value = summary;
  text.setAttribute('aria-label', 'Resumo do pedido de orçamento');

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'copy-button';
  copy.textContent = 'Copiar resumo';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(summary);
      message.textContent = 'Resumo copiado.';
    } catch {
      text.focus();
      text.select();
      message.textContent = 'O texto foi selecionado. Use a opção de copiar do dispositivo.';
    }
  });

  result.replaceChildren(message, text, copy);
  result.hidden = false;
  result.focus();
});

submit.disabled = false;
