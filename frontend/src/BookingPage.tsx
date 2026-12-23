import {
  Button,
  Card,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useCallback, useEffect, useState } from 'react';
import {
  getEventTypeSlots,
  listEventTypes,
  type EventType,
  type EventTypeSlots,
  type Slot,
} from './api.ts';
import {
  formatOwnerDateLabel,
  formatSlotButtonLabel,
  formatUtcOffset,
  resolveGuestTimezone,
} from './format.ts';

type LoadStatus = 'loading' | 'error' | 'ready';
type SlotsStatus = 'idle' | 'loading' | 'error' | 'ready';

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
        setSelectedDate(firstAvailableDay?.date ?? null);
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
        }
      })
      .catch(() => {
        setStatus('error');
      });
  };

  const selectedDay =
    slotsData?.days.find((day) => day.date === selectedDate) ?? null;
  const hasAnySlots =
    slotsData?.days.some((day) => day.slots.length > 0) ?? false;
  const guestTimezone = slotsData
    ? resolveGuestTimezone(slotsData.timezone)
    : null;
  const offsetReference = new Date();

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
                      onClick={() => {
                        if (eventType.id === selectedEventTypeId) {
                          return;
                        }
                        setSelectedEventTypeId(eventType.id);
                        setSlotsStatus('loading');
                        setSlotsData(null);
                        setSelectedDate(null);
                        setSelectedSlot(null);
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
                {slotsStatus === 'loading' && (
                  <Group gap="sm" role="status" aria-label="Загрузка слотов">
                    <Loader size="sm" />
                    <Text>Загрузка...</Text>
                  </Group>
                )}

                {slotsStatus === 'error' && (
                  <Card withBorder radius="md" padding="lg">
                    <Stack gap="md" align="flex-start">
                      <Text role="alert">Не удалось загрузить данные</Text>
                      <Button
                        onClick={() => {
                          setSlotsStatus('loading');
                          setSlotsData(null);
                          setSelectedDate(null);
                          setSelectedSlot(null);
                          setSlotsRetryToken((value) => value + 1);
                        }}
                      >
                        Повторить
                      </Button>
                    </Stack>
                  </Card>
                )}

                {slotsStatus === 'ready' && slotsData && (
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
                            onClick={() => {
                              setSelectedDate(day.date);
                              setSelectedSlot(null);
                            }}
                          >
                            {formatOwnerDateLabel(day.date)}
                          </Button>
                        );
                      })}
                    </div>

                    {guestTimezone && (
                      <Text size="sm">
                        Время указано в вашем часовом поясе: {guestTimezone} (
                        {formatUtcOffset(guestTimezone, offsetReference)})
                      </Text>
                    )}

                    {!hasAnySlots && <Text>Свободных слотов нет</Text>}

                    {hasAnySlots &&
                      selectedDay &&
                      selectedDay.slots.length === 0 && (
                        <Text>На этот день свободного времени нет</Text>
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
                                onClick={() => setSelectedSlot(slot)}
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
