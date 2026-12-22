import {
  Button,
  Card,
  Container,
  List,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { Link } from 'react-router-dom';

export default function LandingPage() {
  return (
    <Container py="xl" size="md">
      <Stack gap="xl">
        <Stack gap="sm">
          <Title order={1}>Календарь звонков</Title>
          <Text c="dimmed" size="lg">
            Планирование встреч без регистрации и лишних интеграций
          </Text>
        </Stack>

        <SimpleGrid cols={{ base: 1, sm: 2 }}>
          <Card withBorder radius="md" padding="lg">
            <Stack gap="sm">
              <Title order={2}>Владелец</Title>
              <List>
                <List.Item>Создаёт расписание без регистрации</List.Item>
                <List.Item>
                  Получает Публичную ссылку и Приватную ссылку
                </List.Item>
                <List.Item>Делится Публичной ссылкой с Гостем</List.Item>
              </List>
            </Stack>
          </Card>

          <Card withBorder radius="md" padding="lg">
            <Stack gap="sm">
              <Title order={2}>Гость</Title>
              <List>
                <List.Item>Открывает Публичную ссылку</List.Item>
                <List.Item>Видит свободное время встреч</List.Item>
                <List.Item>Бронирует время встречи без регистрации</List.Item>
              </List>
            </Stack>
          </Card>
        </SimpleGrid>

        <div>
          <Button component={Link} to="/book" size="md">
            Перейти к записи
          </Button>
        </div>
      </Stack>
    </Container>
  );
}
