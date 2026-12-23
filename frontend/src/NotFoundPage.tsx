import { Button, Container, Stack, Text, Title } from '@mantine/core';
import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <Container py="xl" size="md">
      <Stack gap="md" align="flex-start">
        <Title order={1}>Страница не найдена</Title>
        <Text>Такого адреса нет.</Text>
        <Button component={Link} to="/">
          На главную
        </Button>
      </Stack>
    </Container>
  );
}
