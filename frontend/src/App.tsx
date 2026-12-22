import '@mantine/core/styles.css';

import { Container, MantineProvider, Text, Title } from '@mantine/core';
import type { HealthResponse } from './client';

const healthStub: HealthResponse = { status: 'ok' };

export default function App() {
  return (
    <MantineProvider>
      <Container py="xl">
        <Title order={1}>Календарь звонков</Title>
        <Text c="dimmed">Статус API: {healthStub.status}</Text>
      </Container>
    </MantineProvider>
  );
}
