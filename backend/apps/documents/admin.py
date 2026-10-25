from django.contrib import admin

from apps.documents.models import Document, DocumentDownload


class DocumentDownloadInline(admin.TabularInline):
    model = DocumentDownload
    extra = 0
    readonly_fields = ("user", "ip_address", "downloaded_at")
    can_delete = False


@admin.register(Document)
class DocumentAdmin(admin.ModelAdmin):
    list_display = (
        "original_name", "document_type", "owner_type", "owner_id",
        "is_sensitive", "scan_status", "version", "is_archived", "created_at",
    )
    list_filter = ("document_type", "is_sensitive", "scan_status", "is_archived")
    search_fields = ("original_name", "checksum")
    readonly_fields = ("mime_type", "size_bytes", "checksum", "scan_status", "uploaded_by")
    inlines = [DocumentDownloadInline]

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(DocumentDownload)
class DocumentDownloadAdmin(admin.ModelAdmin):
    list_display = ("document", "user", "ip_address", "downloaded_at")
    readonly_fields = ("document", "user", "ip_address", "downloaded_at")

    def has_delete_permission(self, request, obj=None):
        return False
