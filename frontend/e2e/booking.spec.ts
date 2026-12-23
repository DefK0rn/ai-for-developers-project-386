import { randomUUID } from 'node:crypto';
import type { APIRequestContext } from '@playwright/test';
import { expect, test } from './fixtures';
import type { AppServer } from './fixtures';

interface EventType {
  id: number;
  name: string;
  description: string;
  durationMinutes: number;
}

interface Slot {
  startAt: string;
  endAt: string;
}

interface SlotDay {
  date: string;
  slots: Slot[];
}

interface EventTypeSlots {
  eventTypeId: number;
  timezone: string;
  window: { from: string; to: string };
  days: SlotDay[];
}

const GUEST_TIMEZONE = 'America/New_York';

function uniqueSuffix(): string {
  return randomUUID().slice(0, 8);
}

async function createEventType(
  request: APIRequestContext,
  app: AppServer,
  name: string,
  durationMinutes = 60,
): Promise<EventType> {
  const response = await request.post(`${app.apiURL}/api/event-types`, {
    headers: app.ownerHeaders,
    data: { name, durationMinutes },
  });
  expect(response.status()).toBe(201);
  return (await response.json()) as EventType;
}

async function getSlots(
  request: APIRequestContext,
  app: AppServer,
  eventTypeId: number,
): Promise<EventTypeSlots> {
  const response = await request.get(
    `${app.apiURL}/api/event-types/${eventTypeId}/slots`,
  );
  expect(response.status()).toBe(200);
  return (await response.json()) as EventTypeSlots;
}

function firstAvailableDay(
  slots: EventTypeSlots,
): { day: SlotDay; slot: Slot } {
  const day = slots.days.find((item) => item.slots.length > 0);
  if (!day) {
    throw new Error('No available days in slots response');
  }
  return { day, slot: day.slots[0] };
}

function dayWithAtLeastTwoSlots(
  slots: EventTypeSlots,
): { day: SlotDay; first: Slot; second: Slot } {
  const day = slots.days.find((item) => item.slots.length >= 2);
  if (!day) {
    throw new Error('No day with at least two slots');
  }
  return { day, first: day.slots[0], second: day.slots[1] };
}

function timeInZone(isoMoment: string, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(isoMoment));
}

test.describe('Гость', () => {
  test.use({ timezoneId: GUEST_TIMEZONE });

  test('успешно бронирует слот и видит время в своём часовом поясе', async ({
    page,
    request,
    app,
  }) => {
    const suffix = uniqueSuffix();
    const eventName = `E2E Успех ${suffix}`;
    const guestName = `Гость ${suffix}`;
    const guestContact = `guest-${suffix}@example.com`;
    const eventType = await createEventType(request, app, eventName);
    const slots = await getSlots(request, app, eventType.id);
    const { slot } = firstAvailableDay(slots);
    const expectedTime = timeInZone(slot.startAt, GUEST_TIMEZONE);
    expect(slots.timezone).toBe('Europe/Moscow');

    await page.goto(`${app.baseURL}/book`);
    await page
      .getByRole('button', { name: new RegExp(eventName) })
      .click();

    await expect(
      page.getByRole('group', { name: 'Даты окна записи' }).getByRole('button'),
    ).toHaveCount(14);
    await expect(
      page.getByText(
        'Время указано в вашем часовом поясе: America/New_York (UTC-05:00)',
      ),
    ).toBeVisible();
    await expect(
      page
        .getByRole('group', { name: 'Даты окна записи' })
        .locator('button[aria-pressed="true"]'),
    ).toHaveCount(1);

    const slotButton = page
      .getByRole('group', { name: 'Слоты' })
      .getByRole('button', { name: expectedTime, exact: true });
    await expect(slotButton).toBeVisible();
    await slotButton.click();
    await expect(
      page.getByRole('button', { name: expectedTime, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true');

    await page.getByLabel('Ваше имя').fill(guestName);
    await page.getByLabel('Контакт для связи').fill(guestContact);
    await page
      .getByRole('button', { name: 'Забронировать', exact: true })
      .click();

    await expect(
      page.getByRole('heading', { name: 'Вы записаны' }),
    ).toBeVisible();
    await expect(page.getByText(`Тип события: ${eventName}`)).toBeVisible();
    await expect(
      page.getByRole('button', { name: 'Забронировать ещё' }),
    ).toBeVisible();

    const afterBooking = await getSlots(request, app, eventType.id);
    expect(
      afterBooking.days
        .flatMap((day) => day.slots)
        .some((item) => item.startAt === slot.startAt),
    ).toBe(false);

    await page.getByRole('button', { name: 'Забронировать ещё' }).click();
    await expect(
      page.getByRole('group', { name: 'Слоты' }).getByRole('button'),
    ).toHaveCount((await getSlots(request, app, eventType.id)).days[0].slots.length);
    await expect(
      page.getByRole('button', { name: expectedTime, exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole('button', { name: 'Забронировать', exact: true }),
    ).toHaveCount(0);
  });

  test('получает конфликт 409, сохраняет дату и данные гостя', async ({
    page,
    request,
    app,
  }) => {
    const suffix = uniqueSuffix();
    const eventName = `E2E Конфликт ${suffix}`;
    const guestName = `Гость Конфликт ${suffix}`;
    const guestContact = `conflict-${suffix}@example.com`;
    const otherName = `Другой Гость ${suffix}`;
    const otherContact = `other-${suffix}@example.com`;
    const eventType = await createEventType(request, app, eventName);
    const slots = await getSlots(request, app, eventType.id);
    const { first, second } = dayWithAtLeastTwoSlots(slots);
    const firstTime = timeInZone(first.startAt, GUEST_TIMEZONE);
    const secondTime = timeInZone(second.startAt, GUEST_TIMEZONE);

    await page.goto(`${app.baseURL}/book`);
    await page
      .getByRole('button', { name: new RegExp(eventName) })
      .click();
    await page
      .getByRole('group', { name: 'Слоты' })
      .getByRole('button', { name: firstTime, exact: true })
      .click();
    await page.getByLabel('Ваше имя').fill(guestName);
    await page.getByLabel('Контакт для связи').fill(guestContact);

    const competingBooking = await request.post(
      `${app.apiURL}/api/bookings`,
      {
        data: {
          eventTypeId: eventType.id,
          startAt: first.startAt,
          guestName: otherName,
          guestContact: otherContact,
        },
      },
    );
    expect(competingBooking.status()).toBe(201);

    await page
      .getByRole('button', { name: 'Забронировать', exact: true })
      .click();

    await expect(
      page.getByText('Это время уже занято. Выберите другой слот.'),
    ).toBeVisible();
    await expect(page.getByText(otherName)).toHaveCount(0);
    await expect(page.getByText(otherContact)).toHaveCount(0);
    const dateGroup = page.getByRole('group', { name: 'Даты окна записи' });
    const selectedDate = dateGroup.locator('button[aria-pressed="true"]');
    await expect(selectedDate).toHaveCount(1);
    await expect(
      page
        .getByRole('group', { name: 'Слоты' })
        .getByRole('button', { name: firstTime, exact: true }),
    ).toHaveCount(0);

    const alternativeButton = page
      .getByRole('group', { name: 'Слоты' })
      .getByRole('button', { name: secondTime, exact: true });
    await expect(alternativeButton).toBeVisible();
    await expect(page.getByLabel('Ваше имя')).toHaveCount(0);
    await alternativeButton.click();

    await expect(page.getByLabel('Ваше имя')).toHaveValue(guestName);
    await expect(page.getByLabel('Контакт для связи')).toHaveValue(
      guestContact,
    );
    await expect(selectedDate).toHaveCount(1);
  });
});

test.describe('Владелец', () => {
  test('создаёт тип события, видит бронирование, отменяет его и не может удалить занятый тип', async ({
    page,
    request,
    app,
  }) => {
    const suffix = uniqueSuffix();
    const eventName = `E2E Владелец ${suffix}`;
    const guestName = `Владелец Гость ${suffix}`;
    const guestContact = `owner-${suffix}@example.com`;

    await page.goto(`${app.baseURL}/owner/${app.ownerSecret}`);
    await expect(
      page.getByRole('heading', { name: 'Рабочие часы и часовой пояс' }),
    ).toBeVisible();
    await expect(
      page.getByText('Часовой пояс Владельца: Europe/Moscow'),
    ).toBeVisible();
    await expect(
      page.getByText('Рабочие часы: Mon-Fri 09:00-18:00'),
    ).toBeVisible();

    await page.getByLabel('Название').fill(eventName);
    await page.getByLabel('Описание').fill('Описание E2E');
    await page.getByRole('button', { name: 'Создать', exact: true }).click();
    const createdTypeCard = page
      .getByTestId('event-type-card')
      .filter({ hasText: eventName });
    await expect(createdTypeCard).toBeVisible();

    const eventTypesResponse = await request.get(
      `${app.apiURL}/api/event-types`,
    );
    const eventTypes = (await eventTypesResponse.json()) as EventType[];
    const eventType = eventTypes.find((item) => item.name === eventName);
    if (!eventType) {
      throw new Error('Created event type not found via API');
    }
    const slots = await getSlots(request, app, eventType.id);
    const { slot } = firstAvailableDay(slots);
    const bookingResponse = await request.post(
      `${app.apiURL}/api/bookings`,
      {
        data: {
          eventTypeId: eventType.id,
          startAt: slot.startAt,
          guestName,
          guestContact,
        },
      },
    );
    expect(bookingResponse.status()).toBe(201);

    await page.reload();
    const bookingCard = page
      .getByTestId('booking-card')
      .filter({ hasText: `Гость: ${guestName}` });
    await expect(bookingCard).toBeVisible();
    await expect(
      bookingCard.getByText(`Контакт: ${guestContact}`),
    ).toBeVisible();
    await expect(bookingCard.getByText('Статус: Активно')).toBeVisible();
    const ownerTime = timeInZone(slot.startAt, 'Europe/Moscow');
    await expect(
      bookingCard.getByText(
        new RegExp(`, ${ownerTime} \\(Europe\\/Moscow\\)`),
      ),
    ).toBeVisible();

    await bookingCard
      .getByRole('button', { name: 'Отменить бронирование' })
      .click();
    await expect(
      page.getByTestId('booking-card').filter({ hasText: `Гость: ${guestName}` }),
    ).toHaveCount(0);

    const afterCancelSlots = await getSlots(request, app, eventType.id);
    expect(
      afterCancelSlots.days
        .flatMap((day) => day.slots)
        .some((item) => item.startAt === slot.startAt),
    ).toBe(true);

    await page.getByLabel('Показать отменённые').check();
    const cancelledCard = page
      .getByTestId('booking-card')
      .filter({ hasText: `Гость: ${guestName}` });
    await expect(cancelledCard).toBeVisible();
    await expect(cancelledCard.getByText('Статус: Отменено')).toBeVisible();

    await createdTypeCard
      .getByRole('button', { name: 'Удалить', exact: true })
      .click();
    await expect(
      page.getByText(
        'Тип события используется в бронированиях',
      ),
    ).toBeVisible();
    await expect(createdTypeCard).toBeVisible();
  });
});
