const year = document.querySelector('#year');
if (year) year.textContent = new Date().getFullYear();

const menu = document.querySelector('.menu-toggle');
const navigation = document.querySelector('#site-nav');
const header = menu.closest('header');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Fechar menu' : 'Abrir menu');
  header.classList.toggle('menu-open', open);
}

header.classList.add('js-menu');
menu.hidden = false;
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

const filters = [...document.querySelectorAll('[data-filter]')];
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
  if (catalogCount) {
    catalogCount.textContent = visible === 1 ? '1 linha de equipamentos' : `${visible} linhas de equipamentos`;
  }
}

const initialFilter = filters.find((button) => button.dataset.filter === 'todos');
if (initialFilter) {
  const filterGroup = initialFilter.closest('.filters');
  if (filterGroup) filterGroup.hidden = false;
  filterProducts(initialFilter);
}
for (const button of filters) {
  button.addEventListener('click', () => filterProducts(button));
}

const form = document.querySelector('#quote-form');
const interest = form.elements.namedItem('interest');
const configuration = form.elements.namedItem('configuration');
const configurationPanel = document.querySelector('#quote-configuration');
const configurationSummary = configurationPanel?.querySelector('[data-configuration-summary]');
const removeConfiguration = configurationPanel?.querySelector('[data-remove-configuration]');
const submit = document.querySelector('#quote-submit');
const submitLabel = submit.querySelector('[data-submit-label]') ?? submit;
const note = document.querySelector('#quote-note');
const result = document.querySelector('#form-result');
const statusURL = new URL('status', form.action);
let receivesQuotes = false;
let submitting = false;
let unconfirmedSubmission;

function setConfiguration(value) {
  configuration.value = value;
  if (configurationSummary) configurationSummary.textContent = value;
  if (configurationPanel) configurationPanel.hidden = !value;
}

const simulator = document.querySelector('#personalize');
const workbench = simulator.querySelector('.forge-workbench');
workbench.inert = true;

async function loadSimulator() {
  try {
    const { selectedConfiguration } = await import('./configurator.js');
    document.querySelector('#config-quote').addEventListener('click', () => setConfiguration(selectedConfiguration()));
    document.querySelector('#config-reset').addEventListener('click', () => setConfiguration(''));
    workbench.inert = false;
  } catch (error) {
    console.error('Não foi possível carregar o simulador da Iron Forge.', error);
    workbench.hidden = true;
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = 'O simulador está indisponível. Escolha um produto no catálogo para preparar seu orçamento.';
    workbench.before(status);
  }
}

if (location.hash === '#personalize' || !('IntersectionObserver' in window)) {
  loadSimulator();
} else {
  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    loadSimulator();
  }, { rootMargin: '600px' });
  observer.observe(simulator);
}

removeConfiguration?.addEventListener('click', () => {
  setConfiguration('');
  interest.focus();
});
interest.addEventListener('change', () => setConfiguration(''));

for (const link of document.querySelectorAll('[data-product]')) {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    interest.value = link.dataset.product;
    setConfiguration('');
    form.elements.namedItem('name').focus({ preventScroll: true });
  });
}

function updateFormMode() {
  if (!submitting) submitLabel.textContent = receivesQuotes ? 'Enviar solicitação' : 'Preparar resumo';
  note.textContent = receivesQuotes
    ? 'Usaremos seus dados para responder a esta solicitação.'
    : 'Prepare um resumo para copiar e compartilhar pelo canal comercial oficial.';
}

async function checkQuoteStatus() {
  try {
    const response = await fetch(statusURL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(4000),
    });
    if (response.ok) receivesQuotes = (await response.json()).receives_quotes === true;
  } catch {
    receivesQuotes = false;
  } finally {
    updateFormMode();
  }
}

checkQuoteStatus();

function showResult(message) {
  const description = document.createElement('p');
  description.textContent = message;
  result.replaceChildren(description);
  result.hidden = false;
}

function showSummary(fields, message) {
  const lines = [
    ['Nome', fields.name],
    ['E-mail', fields.email],
    ['Interesse', fields.interest],
    ['Tipo de espaço', fields.profile],
    ['Cidade/UF', fields.city],
    ['Detalhes', fields.details],
    ['Projeto personalizado', fields.configuration],
  ];
  const summary = lines
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');
  const text = document.createElement('textarea');
  text.readOnly = true;
  text.value = summary;
  text.setAttribute('aria-label', 'Resumo da solicitação');

  const copy = document.createElement('button');
  copy.type = 'button';
  copy.className = 'copy-button';
  copy.textContent = 'Copiar resumo';
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(summary);
      copy.textContent = 'Resumo copiado';
    } catch {
      text.focus();
      text.select();
      copy.textContent = 'Copie o texto selecionado';
    }
  });

  showResult(message);
  result.append(text, copy);
}

function formFields() {
  return Object.fromEntries(new FormData(form));
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting) return;

  const fields = formFields();
  const submission = JSON.stringify(fields);
  const sendingQuote = receivesQuotes;
  const unconfirmedMessage = 'O recebimento ficou sem confirmação. Guarde o resumo e consulte a equipe antes de tentar novamente.';
  if (submission === unconfirmedSubmission) {
    showSummary(fields, unconfirmedMessage);
    result.focus();
    return;
  }
  submitting = true;
  submit.disabled = true;
  submitLabel.textContent = 'Processando…';
  result.hidden = true;
  try {
    if (!sendingQuote) {
      showSummary(fields, 'Seu resumo está pronto para copiar e compartilhar pelo canal comercial oficial.');
      return;
    }

    const response = await fetch(form.action, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: submission,
      signal: AbortSignal.timeout(10000),
    });
    const payload = await response.json();
    if (response.status === 201 && typeof payload.id === 'string') {
      showResult(`Solicitação registrada. Guarde o protocolo ${payload.id}.`);
      if (submission === JSON.stringify(formFields())) {
        form.reset();
        setConfiguration('');
      }
    } else if (response.status >= 400 && response.status < 500 && typeof payload.error === 'string') {
      showResult(payload.error);
    } else if (response.status === 503 && typeof payload.error === 'string') {
      showSummary(fields, payload.error + ' Você pode copiar e guardar o resumo.');
    } else {
      throw new Error('Resposta inesperada do serviço de orçamentos');
    }
  } catch {
    unconfirmedSubmission = submission;
    showSummary(fields, unconfirmedMessage);
  } finally {
    submitting = false;
    submit.disabled = false;
    updateFormMode();
    if (!result.hidden && (document.activeElement === document.body || form.contains(document.activeElement))) {
      result.focus();
    }
  }
});

submit.disabled = false;
submit.hidden = false;
