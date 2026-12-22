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
import { listEventTypes, type EventType } from './api.ts';

type LoadStatus = 'loading' | 'error' | 'ready';

export default function BookingPage() {
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [status, setStatus] = useState<LoadStatus>('loading');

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

  const retry = () => {
    setStatus('loading');
    fetchEventTypes()
      .then(({ data }) => {
        setEventTypes(data);
        setStatus('ready');
      })
      .catch(() => {
        setStatus('error');
      });
  };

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
              <Button onClick={retry}>Повторить</Button>
            </Stack>
          </Card>
        )}

        {status === 'ready' && eventTypes.length === 0 && (
          <Card withBorder radius="md" padding="lg">
            <Text>Пока нет доступных типов событий</Text>
          </Card>
        )}

        {status === 'ready' && eventTypes.length > 0 && (
          <Stack gap="md">
            <Title order={2}>Типы событий</Title>
            <Stack
              component="ul"
              gap="sm"
              style={{ listStyle: 'none', padding: 0, margin: 0 }}
            >
              {eventTypes.map((eventType) => (
                <Card
                  component="li"
                  key={eventType.id}
                  withBorder
                  radius="md"
                  padding="md"
                >
                  <Stack gap={4}>
                    <Text fw={600}>{eventType.name}</Text>
                    {eventType.description && (
                      <Text c="dimmed">{eventType.description}</Text>
                    )}
                    <Text size="sm">{eventType.durationMinutes} минут</Text>
                  </Stack>
                </Card>
              ))}
            </Stack>
          </Stack>
        )}
      </Stack>
    </Container>
  );
}
