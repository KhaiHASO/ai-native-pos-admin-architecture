<?php
declare(strict_types=1);

namespace App\Core;

abstract class Controller
{
    protected function render(string $view, array $data = [], string $layout = 'main'): void
    {
        header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
        $viewFile = dirname(__DIR__) . '/Views/' . $view . '.php';
        if (!is_file($viewFile)) {
            http_response_code(500);
            echo "View not found: $view";
            return;
        }

        extract($data, EXTR_SKIP);
        ob_start();
        require $viewFile;
        $content = (string) ob_get_clean();

        $layoutFile = dirname(__DIR__) . '/Views/layouts/' . $layout . '.php';
        if (is_file($layoutFile)) {
            require $layoutFile;
        } else {
            echo $content;
        }
    }

    protected function json(mixed $payload, int $status = 200): void
    {
        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }

    protected function jsonBody(): array
    {
        $raw = file_get_contents('php://input');
        if ($raw === false || trim($raw) === '') {
            return [];
        }
        $decoded = json_decode($raw, true);
        return is_array($decoded) ? $decoded : [];
    }

    protected function actorId(): string
    {
        $headerActor = $_SERVER['HTTP_X_ACTOR_ID'] ?? null;
        if (is_string($headerActor) && $headerActor !== '') {
            return $headerActor;
        }
        $body = $this->jsonBody();
        if (isset($body['user_id']) && is_string($body['user_id'])) {
            return $body['user_id'];
        }
        if (isset($_GET['user_id']) && is_string($_GET['user_id'])) {
            return $_GET['user_id'];
        }
        return 'owner_01';
    }
}
