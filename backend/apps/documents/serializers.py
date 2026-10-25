from rest_framework import serializers

from apps.documents.models import Document, DocumentType


class DocumentSerializer(serializers.ModelSerializer):
    document_type_display = serializers.CharField(source="get_document_type_display", read_only=True)
    scan_status_display = serializers.CharField(source="get_scan_status_display", read_only=True)
    uploaded_by_name = serializers.CharField(source="uploaded_by.full_name", read_only=True)
    is_expired = serializers.BooleanField(read_only=True)
    size_kb = serializers.SerializerMethodField()
    download_count = serializers.SerializerMethodField()

    class Meta:
        model = Document
        fields = [
            "id", "original_name", "document_type", "document_type_display",
            "owner_type", "owner_id", "branch", "mime_type", "size_bytes", "size_kb",
            "checksum", "expiry_date", "is_expired", "version", "scan_status",
            "scan_status_display", "is_sensitive", "is_archived", "note",
            "uploaded_by_name", "download_count", "created_at",
        ]
        read_only_fields = fields

    def get_size_kb(self, obj):
        return round(obj.size_bytes / 1024, 1)

    def get_download_count(self, obj):
        return obj.downloads.count()


class DocumentUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    document_type = serializers.ChoiceField(choices=DocumentType.choices)
    owner_type = serializers.CharField(required=False, allow_blank=True)
    owner_id = serializers.IntegerField(required=False, allow_null=True)
    expiry_date = serializers.DateField(required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True)
    is_sensitive = serializers.BooleanField(required=False)
