(() => {
  const EDIT_FIELDS = ['full_name', 'email', 'phone', 'delivery_address', 'delivery_type', 'delivery_time', 'comment'];
  const ASAP_TEXT = 'Как можно скорее (с 7:00 до 23:00)';

  const body = document.getElementById('orders-body');
  const wrap = document.getElementById('orders-wrap');
  const emptyMessage = document.getElementById('orders-empty');

  let orders = [];

  function findDish(category, id) {
    return dishes.find((dish) => dish.category === category && dish.keyword.split('-')[1] === String(id));
  }

  function orderItems(order) {
    return CATEGORY_ORDER.filter((category) => order[ID_FIELDS[category]]).map((category) => {
      const id = order[ID_FIELDS[category]];
      const dish = findDish(category, id);
      return { name: dish ? dish.name : `Блюдо №${id}`, price: dish ? dish.price : 0 };
    });
  }

  const orderTotal = (order) => orderItems(order).reduce((sum, item) => sum + item.price, 0);
  const formatDate = (value) => new Date(value).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  const deliveryText = (order) =>
    order.delivery_type === 'by_time' ? (order.delivery_time || '').slice(0, 5) : ASAP_TEXT;

  function openModal(title, content, actions) {
    const overlay = el('div', 'modal-overlay');
    const box = el('div', 'modal');
    const head = el('div', 'modal-head');
    const foot = el('div', 'modal-foot');
    const closeModal = () => overlay.remove();

    const closeButton = el('button', 'modal-close', '×');
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Закрыть');
    closeButton.addEventListener('click', closeModal);
    head.append(el('h3', null, title), closeButton);

    actions.forEach(({ text, primary, run }) => {
      const button = el('button', primary ? 'btn btn-submit' : 'btn', text);
      button.type = 'button';
      button.addEventListener('click', () => (run ? run(closeModal) : closeModal()));
      foot.append(button);
    });

    box.append(head, content, foot);
    overlay.append(box);
    document.body.append(overlay);
  }

  async function perform(request, message, closeModal) {
    try {
      await request();
    } catch (err) {
      console.error(err);
      showNotification(err.message || 'Не удалось выполнить операцию');
      return;
    }
    closeModal();
    showNotification(message);
    await refresh();
  }

  function infoRow(label, value) {
    const row = el('p', 'info-row');
    row.append(el('strong', null, label), value);
    return row;
  }

  function showDetails(order) {
    const content = el('div', 'modal-body');
    const items = orderItems(order);
    const list = el('ul');
    items.forEach((item) => list.append(el('li', null, `${item.name} — ${item.price} ₽`)));

    content.append(
      infoRow('Дата оформления', formatDate(order.created_at)),
      infoRow('Имя', order.full_name),
      infoRow('Телефон', order.phone),
      infoRow('Email', order.email),
      infoRow('Адрес доставки', order.delivery_address),
      infoRow('Время доставки', deliveryText(order)),
      infoRow('Комментарий', order.comment || '—'),
      infoRow('Состав заказа', ''),
      list,
      infoRow('Стоимость', `${orderTotal(order)} ₽`)
    );
    openModal('Просмотр заказа', content, [{ text: 'Ок' }]);
  }

  function showEdit(order) {
    const form = el('form', 'modal-body');
    form.innerHTML = `
      <label>Имя<input name="full_name" required></label>
      <label>Email<input type="email" name="email" required></label>
      <label>Телефон<input type="tel" name="phone" required></label>
      <label>Адрес доставки<input name="delivery_address" required></label>
      <label>Тип доставки
        <select name="delivery_type">
          <option value="now">Как можно скорее</option>
          <option value="by_time">К указанному времени</option>
        </select>
      </label>
      <label>Время доставки<input type="time" name="delivery_time" min="07:00" max="23:00" step="300"></label>
      <label>Комментарий<textarea name="comment" rows="3"></textarea></label>
    `;

    EDIT_FIELDS.forEach((name) => {
      form.elements[name].value = (order[name] ?? '').toString();
    });
    form.elements.delivery_time.value = (order.delivery_time || '').slice(0, 5);

    const syncTime = () => {
      const scheduled = form.elements.delivery_type.value === 'by_time';
      form.elements.delivery_time.disabled = !scheduled;
      form.elements.delivery_time.required = scheduled;
    };
    form.elements.delivery_type.addEventListener('change', syncTime);
    form.addEventListener('submit', (e) => e.preventDefault());
    syncTime();

    const save = (closeModal) => {
      if (!form.reportValidity()) return;
      const data = {};
      EDIT_FIELDS.forEach((name) => {
        data[name] = form.elements[name].value;
      });
      if (data.delivery_type === 'now') delete data.delivery_time;
      perform(() => api(`/orders/${order.id}`, 'PUT', data), 'Заказ успешно изменён', closeModal);
    };

    openModal('Редактирование заказа', form, [
      { text: 'Сохранить', primary: true, run: save },
      { text: 'Отмена' },
    ]);
  }

  function showDelete(order, number) {
    const content = el('div', 'modal-body');
    content.append(el('p', null, `Вы уверены, что хотите удалить заказ №${number}?`));
    openModal('Удаление заказа', content, [
      {
        text: 'Да',
        primary: true,
        run: (closeModal) => perform(() => api(`/orders/${order.id}`, 'DELETE'), 'Заказ успешно удалён', closeModal),
      },
      { text: 'Отмена' },
    ]);
  }

  function actionButton(text, handler) {
    const button = el('button', 'btn', text);
    button.type = 'button';
    button.addEventListener('click', handler);
    return button;
  }

  function createRow(order, index) {
    const row = el('tr');
    const actions = el('div', 'row-actions');
    actions.append(
      actionButton('Подробнее', () => showDetails(order)),
      actionButton('Редактирование', () => showEdit(order)),
      actionButton('Удаление', () => showDelete(order, index + 1))
    );

    [
      index + 1,
      formatDate(order.created_at),
      orderItems(order).map((item) => item.name).join(', '),
      `${orderTotal(order)} ₽`,
      deliveryText(order),
    ].forEach((value) => row.append(el('td', null, String(value))));

    const actionsCell = el('td');
    actionsCell.append(actions);
    row.append(actionsCell);
    return row;
  }

  function render() {
    body.replaceChildren(...orders.map(createRow));
    wrap.hidden = orders.length === 0;
    emptyMessage.hidden = orders.length > 0;
  }

  async function refresh() {
    try {
      const data = await api('/orders');
      orders = data.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
      render();
    } catch (err) {
      console.error(err);
      showNotification(err.message || 'Не удалось загрузить заказы');
    }
  }

  dishesReady.catch((err) => console.error(err)).then(refresh);
})();
