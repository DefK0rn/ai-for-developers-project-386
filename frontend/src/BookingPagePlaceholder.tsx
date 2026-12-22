import { Card, Container, Stack, Text, Title } from '@mantine/core';

export default function BookingPagePlaceholder() {
  return (
    <Container py="xl" size="md">
      <Card withBorder radius="md" padding="lg">
        <Stack gap="sm">
          <Title order={1}>Страница записи</Title>
          <Text c="dimmed">
            Переход выполнен. Форма бронирования будет добавлена на следующем
            этапе.
          </Text>
        </Stack>
      </Card>
    </Container>
  );
}
