"""Default pagination — page_size overridable per request (the journey
tracker fetches its whole milestone tree in one call)."""

from rest_framework.pagination import PageNumberPagination


class DefaultPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = "page_size"
    max_page_size = 2000
