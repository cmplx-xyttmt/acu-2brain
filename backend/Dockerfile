# 2brain API — Fly.io image
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
RUN SECRET_KEY=collectstatic-placeholder python manage.py collectstatic --noinput
EXPOSE 8000
CMD ["gunicorn", "twobrain.wsgi", "--bind", "0.0.0.0:8000", "--workers", "2"]
