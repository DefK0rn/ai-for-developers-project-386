import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createBooking,
  getEventTypeSlots,
  listEventTypes,
  type Booking,
  type EventType,
  type EventTypeSlots,
  type Slot,
} from './api.ts';
import { detailsToFieldErrors, getApiError } from './errors.ts';
import {
  formatDateInTimeZone,
  formatFullDateLabel,
  formatOwnerDateLabel,
  formatSlotButtonLabel,
  formatTimeInTimeZone,
  formatUtcOffset,
  resolveGuestTimezone,
} from './format.ts';

type LoadStatus = 'loading' | 'error' | 'ready';
type SlotsStatus = 'idle' | 'loading' | 'error' | 'ready';

const MAX_GUEST_NAME_LENGTH = 100;
const MAX_GUEST_CONTACT_LENGTH = 200;

export default function BookingPage() {
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [selectedEventTypeId, setSelectedEventTypeId] = useState<number | null>(
    null,
  );

  const [slotsData, setSlotsData] = useState<EventTypeSlots | null>(null);
  const [slotsStatus, setSlotsStatus] = useState<SlotsStatus>('idle');
  const [slotsRetryToken, setSlotsRetryToken] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const keepDateRef = useRef<string | null>(null);

  const [guestName, setGuestName] = useState('');
  const [guestContact, setGuestContact] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [conflictError, setConflictError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingResult, setBookingResult] = useState<Booking | null>(null);

  const fetchEventTypes = useCallback(
    () => listEventTypes({ throwOnError: true }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    fetchEventTypes()
      .then(({ data }) => {
        if (cancelled) {
          return;
        }
        setEventTypes(data);
        setStatus('ready');
        if (data.length === 1) {
          setSelectedEventTypeId(data[0].id);
          setSlotsStatus('loading');
          setSlotsData(null);
          setSelectedDate(null);
          setSelectedSlot(null);
          keepDateRef.current = null;
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [fetchEventTypes]);

  useEffect(() => {
    if (selectedEventTypeId === null) {
      return;
    }

    let cancelled = false;
    const dateToKeep = keepDateRef.current;
    getEventTypeSlots({
      path: { id: selectedEventTypeId },
      throwOnError: true,
    })
      .then(({ data }) => {
        if (cancelled) {
          return;
        }
        setSlotsData(data);
        setSlotsStatus('ready');
        const firstAvailableDay = data.days.find((day) => day.slots.length > 0);
        if (
          dateToKeep &&
          data.days.some((day) => day.date === dateToKeep)
        ) {
          setSelectedDate(dateToKeep);
        } else {
          setSelectedDate(firstAvailableDay?.date ?? null);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSlotsStatus('error');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedEventTypeId, slotsRetryToken]);

  const retryEventTypes = () => {
    setStatus('loading');
    fetchEventTypes()
      .then(({ data }) => {
        setEventTypes(data);
        setStatus('ready');
        if (data.length === 1) {
          setSelectedEventTypeId(data[0].id);
          setSlotsStatus('loading');
          setSlotsData(null);
          setSelectedDate(null);
          setSelectedSlot(null);
          keepDateRef.current = null;
        }
      })
      .catch(() => {
        setStatus('error');
      });
  };

  const reloadSlots = (keepDate: string | null) => {
    keepDateRef.current = keepDate;
    setSlotsStatus('loading');
    setSlotsData(null);
    setSelectedSlot(null);
    setSlotsRetryToken((value) => value + 1);
  };

  const selectedDay =
    slotsData?.days.find((day) => day.date === selectedDate) ?? null;
  const hasAnySlots =
    slotsData?.days.some((day) => day.slots.length > 0) ?? false;
  const guestTimezone = slotsData
    ? resolveGuestTimezone(slotsData.timezone)
    : null;
  const offsetReferenceIso = slotsData
    ? (slotsData.days.flatMap((day) => day.slots)[0]?.startAt ??
      `${slotsData.window.from}T12:00:00Z`)
    : null;
  const selectedEventType =
    eventTypes.find((eventType) => eventType.id === selectedEventTypeId) ??
    null;

  const handleSubmit = async () => {
    if (
      selectedEventTypeId === null ||
      selectedSlot === null ||
      !selectedEventType ||
      !guestTimezone
    ) {
      return;
    }

    setSubmitError('');
    setConflictError('');
    const errors: Record<string, string> = {};
    const trimmedName = guestName.trim();
    const trimmedContact = guestContact.trim();
    if (!trimmedName) {
      errors.guestName = 'Введите имя';
    }
    if (!trimmedContact) {
      errors.guestContact = 'Укажите контакт для связи';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      const response = await createBooking({
        body: {
          eventTypeId: selectedEventTypeId,
          startAt: selectedSlot.startAt,
          guestName: trimmedName,
          guestContact: trimmedContact,
        },
        throwOnError: true,
      });
      setBookingResult(response.data);
      setSelectedSlot(null);
    } catch (error: unknown) {
      const apiError = getApiError(error);
      if (apiError.code === 'slot_conflict') {
        setConflictError(apiError.message);
        reloadSlots(selectedDate);
      } else if (apiError.details.length > 0) {
        const mapped = detailsToFieldErrors(apiError.details);
        const nextFieldErrors: Record<string, string> = {};
        const otherErrors: string[] = [];
        for (const [field, message] of Object.entries(mapped)) {
          if (field === 'guestName' || field === 'guestContact') {
            nextFieldErrors[field] = message;
          } else {
            otherErrors.push(message);
          }
        }
        setFieldErrors(nextFieldErrors);
        if (otherErrors.length > 0) {
          setSubmitError(otherErrors[0]);
        }
      } else {
        setSubmitError(apiError.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleBookMore = () => {
    setBookingResult(null);
    setSelectedSlot(null);
    setGuestName('');
    setGuestContact('');
    setFieldErrors({});
    setSubmitError('');
    setConflictError('');
    keepDateRef.current = null;
    setSlotsStatus('loading');
    setSlotsData(null);
    setSelectedDate(null);
    setSlotsRetryToken((value) => value + 1);
  };

  const slotSummary =
    selectedSlot && guestTimezone && selectedEventType
      ? {
          date: formatFullDateLabel(
            formatDateInTimeZone(selectedSlot.startAt, guestTimezone),
          ),
          time: formatTimeInTimeZone(selectedSlot.startAt, guestTimezone),
        }
      : null;

  return (
    <Container py="xl" size="md">
      <Stack gap="lg">
        <Title order={1}>Страница записи</Title>

        {status === 'loading' && (
          <Group gap="sm" role="status" aria-label="Загрузка">
            <Loader size="sm" />
            <Text>Загрузка...</Text>
          </Group>
        )}

        {status === 'error' && (
          <Card withBorder radius="md" padding="lg">
            <Stack gap="md" align="flex-start">
              <Text role="alert">Не удалось загрузить данные</Text>
              <Button onClick={retryEventTypes}>Повторить</Button>
            </Stack>
          </Card>
        )}

        {status === 'ready' && eventTypes.length === 0 && (
          <Card withBorder radius="md" padding="lg">
            <Text>Пока нет доступных типов событий</Text>
          </Card>
        )}

        {status === 'ready' && eventTypes.length > 0 && (
          <Stack gap="lg">
            <Stack gap="sm">
              <Title order={2}>Тип события</Title>
              <Stack gap="sm">
                {eventTypes.map((eventType) => {
                  const selected = selectedEventTypeId === eventType.id;
                  return (
                    <Button
                      key={eventType.id}
                      variant={selected ? 'filled' : 'default'}
                      aria-pressed={selected}
                      disabled={submitting}
                      onClick={() => {
                        if (eventType.id === selectedEventTypeId) {
                          return;
                        }
                        setSelectedEventTypeId(eventType.id);
                        setSlotsStatus('loading');
                        setSlotsData(null);
                        setSelectedDate(null);
                        setSelectedSlot(null);
                        keepDateRef.current = null;
                        setBookingResult(null);
                      }}
                      styles={{
                        root: { height: 'auto', padding: '12px 16px' },
                        label: { whiteSpace: 'normal', textAlign: 'left' },
                      }}
                    >
                      <Stack gap={2} align="flex-start">
                        <Text fw={600}>{eventType.name}</Text>
                        {eventType.description && (
                          <Text size="sm" c={selected ? 'white' : 'dimmed'}>
                            {eventType.description}
                          </Text>
                        )}
                        <Text size="sm">
                          {eventType.durationMinutes} минут
                        </Text>
                      </Stack>
                    </Button>
                  );
                })}
              </Stack>
            </Stack>

            {selectedEventTypeId !== null && (
              <Stack gap="lg">
                {bookingResult && (
                  <Card withBorder radius="md" padding="lg">
                    <Stack gap="sm">
                      <Title order={2}>Вы записаны</Title>
                      {selectedEventType && guestTimezone && (
                        <Stack gap={4}>
                          <Text>Тип события: {selectedEventType.name}</Text>
                          <Text>
                            Дата:{' '}
                            {formatFullDateLabel(
                              formatDateInTimeZone(
                                bookingResult.startAt,
                                guestTimezone,
                              ),
                            )}
                          </Text>
                          <Text>
                            Время:{' '}
                            {formatTimeInTimeZone(
                              bookingResult.startAt,
                              guestTimezone,
                            )}
                          </Text>
                          <Text>Часовой пояс: {guestTimezone}</Text>
                        </Stack>
                      )}
                      <Text>
                        Бронирование подтверждено. Мы свяжемся с вами по
                        указанному контакту.
                      </Text>
                      <Group>
                        <Button onClick={handleBookMore}>
                          Забронировать ещё
                        </Button>
                      </Group>
                    </Stack>
                  </Card>
                )}

                {!bookingResult && slotsStatus === 'loading' && (
                  <Group gap="sm" role="status" aria-label="Загрузка слотов">
                    <Loader size="sm" />
                    <Text>Загрузка...</Text>
                  </Group>
                )}

                {!bookingResult && slotsStatus === 'error' && (
                  <Card withBorder radius="md" padding="lg">
                    <Stack gap="md" align="flex-start">
                      <Text role="alert">Не удалось загрузить данные</Text>
                      <Button
                        onClick={() => {
                          reloadSlots(null);
                        }}
                      >
                        Повторить
                      </Button>
                    </Stack>
                  </Card>
                )}

                {!bookingResult && slotsStatus === 'ready' && slotsData && (
                  <Stack gap="md">
                    <Title order={2}>Дата и время</Title>
                    <div
                      role="group"
                      aria-label="Даты окна записи"
                      style={{
                        display: 'flex',
                        gap: '8px',
                        overflowX: 'auto',
                        paddingBottom: '4px',
                      }}
                    >
                      {slotsData.days.map((day) => {
                        const selected = selectedDate === day.date;
                        return (
                          <Button
                            key={day.date}
                            variant={selected ? 'filled' : 'default'}
                            aria-pressed={selected}
                            disabled={submitting}
                            onClick={() => {
                              setSelectedDate(day.date);
                              setSelectedSlot(null);
                              setConflictError('');
                              setFieldErrors({});
                              setSubmitError('');
                            }}
                          >
                            {formatOwnerDateLabel(day.date)}
                          </Button>
                        );
                      })}
                    </div>

                    {guestTimezone && offsetReferenceIso && (
                      <Text size="sm">
                        Время указано в вашем часовом поясе: {guestTimezone} (
                        {formatUtcOffset(
                          guestTimezone,
                          new Date(offsetReferenceIso),
                        )}
                        )
                      </Text>
                    )}

                    {!hasAnySlots && <Text>Свободных слотов нет</Text>}

                    {hasAnySlots &&
                      selectedDay &&
                      selectedDay.slots.length === 0 && (
                        <Text>На этот день свободного времени нет</Text>
                      )}

                    {conflictError && (
                      <Alert color="red" role="alert">
                        {conflictError}
                      </Alert>
                    )}

                    {hasAnySlots &&
                      selectedDay &&
                      selectedDay.slots.length > 0 &&
                      guestTimezone && (
                        <Group gap="sm" role="group" aria-label="Слоты">
                          {selectedDay.slots.map((slot) => {
                            const selected =
                              selectedSlot?.startAt === slot.startAt;
                            return (
                              <Button
                                key={slot.startAt}
                                variant={selected ? 'filled' : 'default'}
                                aria-pressed={selected}
                                disabled={submitting}
                                onClick={() => {
                                  setSelectedSlot(slot);
                                  setConflictError('');
                                  setFieldErrors({});
                                  setSubmitError('');
                                }}
                              >
                                {formatSlotButtonLabel(
                                  slot.startAt,
                                  guestTimezone,
                                  selectedDay.date,
                                )}
                              </Button>
                            );
                          })}
                        </Group>
                      )}

                    {selectedSlot &&
                      selectedEventType &&
                      guestTimezone &&
                      slotSummary && (
                        <Card withBorder radius="md" padding="lg">
                          <Stack gap="md">
                            <Title order={2}>Ваши данные</Title>
                            <TextInput
                              label="Ваше имя"
                              value={guestName}
                              maxLength={MAX_GUEST_NAME_LENGTH}
                              disabled={submitting}
                              error={fieldErrors.guestName}
                              onChange={(event) => {
                                setGuestName(event.currentTarget.value);
                              }}
                            />
                            <TextInput
                              label="Контакт для связи"
                              value={guestContact}
                              maxLength={MAX_GUEST_CONTACT_LENGTH}
                              disabled={submitting}
                              error={fieldErrors.guestContact}
                              onChange={(event) => {
                                setGuestContact(event.currentTarget.value);
                              }}
                            />

                            <Stack gap={4} aria-label="Сводка бронирования">
                              <Title order={3}>Сводка</Title>
                              <Text>
                                Тип события: {selectedEventType.name}
                              </Text>
                              <Text>Дата: {slotSummary.date}</Text>
                              <Text>Время: {slotSummary.time}</Text>
                              <Text>Часовой пояс: {guestTimezone}</Text>
                              <Text>
                                Длительность:{' '}
                                {selectedEventType.durationMinutes} минут
                              </Text>
                            </Stack>

                            {submitError && (
                              <Alert color="red" role="alert">
                                {submitError}
                              </Alert>
                            )}

                            <Group>
                              <Button
                                onClick={handleSubmit}
                                disabled={submitting}
                              >
                                Забронировать
                              </Button>
                            </Group>
                          </Stack>
                        </Card>
                      )}
                  </Stack>
                )}
              </Stack>
            )}
          </Stack>
        )}
      </Stack>
    </Container>
  );
}
