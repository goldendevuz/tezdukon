"""
§19 Hujjatlar API.

- Upload: xodim (validatsiya + checksum + skan).
- Ro'yxat: filial/ota-ona doirasida; maxfiy hujjatlar ruxsatga qarab.
- Download: signed URL (qisqa TTL) + audit yozuvi.
"""

import logging

from django.http import FileResponse, Http404
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.audit.services import log_action
from apps.documents.models import Document, DocumentDownload
from apps.documents.serializers import DocumentSerializer, DocumentUploadSerializer
from apps.documents.services import (
    can_access_document,
    generate_download_token,
    is_sensitive_type,
    scan_document,
    validate_upload,
    verify_download_token,
)
from apps.users.models import UserRole

logger = logging.getLogger(__name__)


class DocumentViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Document.objects.select_related("uploaded_by", "branch").order_by("-created_at")
    serializer_class = DocumentSerializer
    permission_classes = [IsAuthenticated]
    filter_backends = [DjangoFilterBackend]
    filterset_fields = ["document_type", "owner_type", "owner_id", "branch", "is_archived"]

    def get_queryset(self):
        qs = super().get_queryset()
        user = self.request.user

        if user.role == UserRole.PARENT:
            # Ota-ona: faqat o'z farzandlariga bog'langan hujjatlar
            from apps.students.models import Student

            child_ids = list(
                Student.objects.filter(parent__user=user).values_list("id", flat=True)
            )
            return qs.filter(owner_type="student", owner_id__in=child_ids)

        if user.has_full_access:
            from apps.common.tenancy import scope_to_tenant
            return scope_to_tenant(qs, user)
        if user.branch_id:
            return qs.filter(branch_id=user.branch_id)
        return qs.none()

    def retrieve(self, request, *args, **kwargs):
        document = self.get_object()
        if not can_access_document(request.user, document):
            raise PermissionDenied("Bu hujjatni ko'rish huquqingiz yo'q.")
        return Response(DocumentSerializer(document).data)

    @action(detail=False, methods=["post"], parser_classes=[MultiPartParser, FormParser])
    def upload(self, request):
        """§19 Fayl yuklash — validatsiya + checksum + skan."""
        if request.user.role == UserRole.PARENT:
            raise PermissionDenied("Ota-ona hujjat yuklay olmaydi.")

        s = DocumentUploadSerializer(data=request.data)
        s.is_valid(raise_exception=True)
        data = s.validated_data
        uploaded = data["file"]

        meta = validate_upload(uploaded, data["document_type"])

        owner_type = (data.get("owner_type") or "").strip()
        owner_id = data.get("owner_id")
        branch = self._resolve_branch(owner_type, owner_id, request.user)

        # Maxfiylik: turi bo'yicha yoki qo'lda belgilangan
        sensitive = data.get("is_sensitive", False) or is_sensitive_type(data["document_type"])

        # Versiya: shu obyekt + tur bo'yicha oldingi hujjatlar soni + 1
        version = 1
        if owner_type and owner_id:
            version = Document.objects.filter(
                owner_type=owner_type, owner_id=owner_id, document_type=data["document_type"],
            ).count() + 1

        document = Document.objects.create(
            file=uploaded,
            original_name=uploaded.name,
            document_type=data["document_type"],
            owner_type=owner_type,
            owner_id=owner_id,
            branch=branch,
            mime_type=meta["mime_type"],
            size_bytes=meta["size_bytes"],
            checksum=meta["checksum"],
            expiry_date=data.get("expiry_date"),
            version=version,
            is_sensitive=sensitive,
            note=data.get("note", ""),
            uploaded_by=request.user,
        )
        scan_document(document)

        log_action(
            user=request.user, action="DOCUMENT_UPLOADED", obj=document,
            after_data={"type": document.document_type, "name": document.original_name, "sensitive": sensitive},
        )
        return Response(DocumentSerializer(document).data, status=201)

    @action(detail=True, methods=["get"], url_path="download-url")
    def download_url(self, request, pk=None):
        """§19.4 Qisqa TTL signed URL qaytaradi."""
        document = self.get_object()
        if not can_access_document(request.user, document):
            raise PermissionDenied("Bu hujjatni yuklab olish huquqingiz yo'q.")

        token = generate_download_token(document.id, request.user.id)
        return Response({
            "download_url": f"/api/documents/download/?token={token}",
            "expires_in": 300,
            "filename": document.original_name,
        })

    @action(detail=True, methods=["post"])
    def archive(self, request, pk=None):
        if request.user.role == UserRole.PARENT:
            raise PermissionDenied("Ruxsat yo'q.")
        document = self.get_object()
        document.is_archived = not document.is_archived
        document.save(update_fields=["is_archived", "updated_at"])
        return Response(DocumentSerializer(document).data)

    def _resolve_branch(self, owner_type, owner_id, user):
        """Bog'langan obyektdan filialni aniqlaydi (yoki foydalanuvchiniki)."""
        if owner_type == "student" and owner_id:
            from apps.students.models import Student

            st = Student.objects.filter(id=owner_id).first()
            if st:
                return st.branch
        return user.branch


class DocumentDownloadView(APIView):
    """
    §19.4 Signed URL orqali fayl beradi + yuklab olishni auditga yozadi.
    Token o'zi autentifikatsiya vazifasini bajaradi (qisqa TTL).
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        token = request.query_params.get("token", "")
        doc_id, token_user_id = verify_download_token(token)

        # Token boshqa foydalanuvchiniki bo'lsa rad etamiz
        if token_user_id != request.user.id:
            raise PermissionDenied("Havola boshqa foydalanuvchiga tegishli.")

        try:
            document = Document.objects.get(id=doc_id)
        except Document.DoesNotExist:
            raise Http404("Hujjat topilmadi.")

        if not can_access_document(request.user, document):
            raise PermissionDenied("Ruxsat yo'q.")

        DocumentDownload.objects.create(
            document=document, user=request.user,
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        log_action(
            user=request.user, action="DOCUMENT_DOWNLOADED", obj=document,
            after_data={"name": document.original_name},
        )

        response = FileResponse(document.file.open("rb"), as_attachment=True, filename=document.original_name)
        return response
