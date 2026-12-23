import {
  Alert,
  Button,
  Card,
  Container,
  Group,
  Loader,
  NativeSelect,
  Stack,
  Text,
  TextInput,
  Textarea,
  Title,
} from '@mantine/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  createEventType,
  deleteEventType,
  getOwnerConfig,
  listEventTypes,
  updateEventType,
  type EventType,
  type OwnerConfig,
} from './api.ts';
import { detailsToFieldErrors, getApiError } from './errors.ts';

type PageStatus = 'loading' | 'unauthorized' | 'error' | 'ready';

interface EventTypeForm {
  name: string;
  description: string;
  durationMinutes: string;
}

const DURATION_OPTIONS = ['60', '120', '180', '240', '300', '360', '420', '480'];

const EMPTY_FORM: EventTypeForm = {
  name: '',
  description: '',
  durationMinutes: '60',
};

export default function OwnerPage() {
  const { secret = '' } = useParams();
  const authHeaders = useMemo(
    () => ({ 'X-Owner-Token': secret }),
    [secret],
  );

  const [status, setStatus] = useState<PageStatus>('loading');
  const [eventTypes, setEventTypes] = useState<EventType[]>([]);
  const [config, setConfig] = useState<OwnerConfig | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const [form, setForm] = useState<EventTypeForm>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<EventTypeForm>(EMPTY_FORM);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});
  const [editError, setEditError] = useState('');
  const [updating, setUpdating] = useState(false);

  const [actionError, setActionError] = useState('');
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getOwnerConfig({ headers: authHeaders, throwOnError: true }),
      listEventTypes({ throwOnError: true }),
    ])
      .then(([configResponse, eventTypesResponse]) => {
        if (cancelled) {
          return;
        }
        setConfig(configResponse.data);
        setEventTypes(eventTypesResponse.data);
        setStatus('ready');
      })
      .catch((error: unknown) => {
        if (cancelled) {
          return;
        }
        const apiError = getApiError(error);
        setStatus(apiError.code === 'unauthorized' ? 'unauthorized' : 'error');
      });
    return () => {
      cancelled = true;
    };
  }, [authHeaders, reloadToken]);

  const refreshEventTypes = useCallback(async () => {
    const response = await listEventTypes({ throwOnError: true });
    setEventTypes(response.data);
  }, []);

  const handleCreate = async () => {
    setFormError('');
    const errors: Record<string, string> = {};
    if (!form.name.trim()) {
      errors.name = 'Введите название';
    }
    const durationMinutes = Number(form.durationMinutes);
    if (!Number.isFinite(durationMinutes)) {
      errors.durationMinutes = 'Выберите длительность';
    }
    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      return;
    }

    setCreating(true);
    setFormErrors({});
    try {
      await createEventType({
        headers: authHeaders,
        body: {
          name: form.name,
          description: form.description,
          durationMinutes,
        },
        throwOnError: true,
      });
      setForm(EMPTY_FORM);
      await refreshEventTypes();
    } catch (error: unknown) {
      const apiError = getApiError(error);
      if (apiError.code === 'unauthorized') {
        setStatus('unauthorized');
        return;
      }
      if (apiError.details.length > 0) {
        setFormErrors(detailsToFieldErrors(apiError.details));
      } else {
        setFormError(apiError.message);
      }
    } finally {
      setCreating(false);
    }
  };

  const startEditing = (eventType: EventType) => {
    setEditingId(eventType.id);
    setEditForm({
      name: eventType.name,
      description: eventType.description,
      durationMinutes: String(eventType.durationMinutes),
    });
    setEditErrors({});
    setEditError('');
  };

  const handleUpdate = async () => {
    if (editingId === null) {
      return;
    }
    setEditError('');
    const errors: Record<string, string> = {};
    if (!editForm.name.trim()) {
      errors.name = 'Введите название';
    }
    const durationMinutes = Number(editForm.durationMinutes);
    if (!Number.isFinite(durationMinutes)) {
      errors.durationMinutes = 'Выберите длительность';
    }
    if (Object.keys(errors).length > 0) {
      setEditErrors(errors);
      return;
    }

    setUpdating(true);
    setEditErrors({});
    try {
      await updateEventType({
        path: { id: editingId },
        headers: authHeaders,
        body: {
          name: editForm.name,
          description: editForm.description,
          durationMinutes,
        },
        throwOnError: true,
      });
      setEditingId(null);
      await refreshEventTypes();
    } catch (error: unknown) {
      const apiError = getApiError(error);
      if (apiError.code === 'unauthorized') {
        setStatus('unauthorized');
        return;
      }
      if (apiError.details.length > 0) {
        setEditErrors(detailsToFieldErrors(apiError.details));
      } else {
        setEditError(apiError.message);
      }
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async (eventTypeId: number) => {
    setActionError('');
    setDeletingId(eventTypeId);
    try {
      await deleteEventType({
        path: { id: eventTypeId },
        headers: authHeaders,
        throwOnError: true,
      });
      if (editingId === eventTypeId) {
        setEditingId(null);
      }
      await refreshEventTypes();
    } catch (error: unknown) {
      const apiError = getApiError(error);
      if (apiError.code === 'unauthorized') {
        setStatus('unauthorized');
        return;
      }
      setActionError(apiError.message);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <Container py="xl" size="lg">
      <Stack gap="lg">
        <Title order={1}>Админская часть</Title>

        {status === 'loading' && (
          <Group gap="sm" role="status" aria-label="Загрузка">
            <Loader size="sm" />
            <Text>Загрузка...</Text>
          </Group>
        )}

        {status === 'unauthorized' && (
          <Alert color="red" title="Доступ запрещён" role="alert">
            Проверьте Приватную ссылку.
          </Alert>
        )}

        {status === 'error' && (
          <Card withBorder radius="md" padding="lg">
            <Stack gap="md" align="flex-start">
              <Text role="alert">Не удалось загрузить данные</Text>
              <Button onClick={() => setReloadToken((value) => value + 1)}>
                Повторить
              </Button>
            </Stack>
          </Card>
        )}

        {status === 'ready' && (
          <>
            {config && (
              <Card withBorder radius="md" padding="lg">
                <Stack gap="xs">
                  <Title order={2}>Рабочие часы и часовой пояс</Title>
                  <Text>Часовой пояс Владельца: {config.timezone}</Text>
                  <Text>Рабочие часы: {config.workingHours}</Text>
                </Stack>
              </Card>
            )}

            <Card withBorder radius="md" padding="lg">
              <Stack gap="md">
                <Title order={2}>Новый тип события</Title>
                {formError && (
                  <Alert color="red" role="alert">
                    {formError}
                  </Alert>
                )}
                <TextInput
                  label="Название"
                  value={form.name}
                  maxLength={100}
                  error={formErrors.name}
                  onChange={(event) => {
                    setForm({ ...form, name: event.currentTarget.value });
                  }}
                />
                <Textarea
                  label="Описание"
                  value={form.description}
                  maxLength={1000}
                  error={formErrors.description}
                  onChange={(event) => {
                    setForm({ ...form, description: event.currentTarget.value });
                  }}
                />
                <NativeSelect
                  label="Длительность"
                  data={DURATION_OPTIONS.map((value) => ({
                    value,
                    label: `${value} минут`,
                  }))}
                  value={form.durationMinutes}
                  error={formErrors.durationMinutes}
                  onChange={(event) => {
                    setForm({ ...form, durationMinutes: event.currentTarget.value });
                  }}
                />
                <Group>
                  <Button onClick={handleCreate} disabled={creating}>
                    Создать
                  </Button>
                </Group>
              </Stack>
            </Card>

            <Stack gap="md">
              <Title order={2}>Типы событий</Title>
              {actionError && (
                <Alert color="red" role="alert">
                  {actionError}
                </Alert>
              )}
              {eventTypes.length === 0 && (
                <Card withBorder radius="md" padding="lg">
                  <Text>Пока нет доступных типов событий</Text>
                </Card>
              )}
              {eventTypes.map((eventType) => (
                <Card
                  key={eventType.id}
                  withBorder
                  radius="md"
                  padding="lg"
                >
                  {editingId === eventType.id ? (
                    <Stack gap="md">
                      {editError && (
                        <Alert color="red" role="alert">
                          {editError}
                        </Alert>
                      )}
                      <TextInput
                        label="Название"
                        value={editForm.name}
                        maxLength={100}
                        error={editErrors.name}
                        onChange={(event) => {
                          setEditForm({
                            ...editForm,
                            name: event.currentTarget.value,
                          });
                        }}
                      />
                      <Textarea
                        label="Описание"
                        value={editForm.description}
                        maxLength={1000}
                        error={editErrors.description}
                        onChange={(event) => {
                          setEditForm({
                            ...editForm,
                            description: event.currentTarget.value,
                          });
                        }}
                      />
                      <NativeSelect
                        label="Длительность"
                        data={DURATION_OPTIONS.map((value) => ({
                          value,
                          label: `${value} минут`,
                        }))}
                        value={editForm.durationMinutes}
                        error={editErrors.durationMinutes}
                        onChange={(event) => {
                          setEditForm({
                            ...editForm,
                            durationMinutes: event.currentTarget.value,
                          });
                        }}
                      />
                      <Group>
                        <Button onClick={handleUpdate} disabled={updating}>
                          Сохранить
                        </Button>
                        <Button
                          variant="default"
                          onClick={() => setEditingId(null)}
                        >
                          Отмена
                        </Button>
                      </Group>
                    </Stack>
                  ) : (
                    <Stack gap="sm">
                      <Text fw={600}>{eventType.name}</Text>
                      {eventType.description && (
                        <Text c="dimmed">{eventType.description}</Text>
                      )}
                      <Text size="sm">
                        {eventType.durationMinutes} минут
                      </Text>
                      <Group>
                        <Button
                          variant="default"
                          onClick={() => startEditing(eventType)}
                        >
                          Редактировать
                        </Button>
                        <Button
                          color="red"
                          variant="light"
                          onClick={() => handleDelete(eventType.id)}
                          disabled={deletingId === eventType.id}
                        >
                          Удалить
                        </Button>
                      </Group>
                    </Stack>
                  )}
                </Card>
              ))}
            </Stack>
          </>
        )}
      </Stack>
    </Container>
  );
}
