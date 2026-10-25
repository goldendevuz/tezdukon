FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV UV_COMPILE_BYTECODE=1
ENV UV_LINK_MODE=copy
ENV PATH="/app/.venv/bin:$PATH"

WORKDIR /app

# System dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    libpq-dev \
    curl \
    gettext \
    && rm -rf /var/lib/apt/lists/*

# Install uv
COPY --from=ghcr.io/astral-sh/uv:latest /uv /usr/local/bin/uv

# Install Python dependencies using uv
COPY pyproject.toml uv.lock* ./
RUN uv sync --no-dev

# Copy project
COPY . .

# Make entrypoint executable
RUN chmod +x entrypoint.sh

# Create directories for static and media
RUN mkdir -p /app/staticfiles /app/media

EXPOSE 8000

ENTRYPOINT ["./entrypoint.sh"]
