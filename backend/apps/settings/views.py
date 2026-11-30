from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.tasks.services import set_visibility, visibility_rows

from . import services
from .serializers import VisibilitySerializer


class VisibilityView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(
            {
                "boards": list(visibility_rows(request.user, "board")),
                "lists": list(visibility_rows(request.user, "list")),
            }
        )

    def patch(self, request):
        serializer = VisibilitySerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(set_visibility(request.user, **serializer.validated_data))


class SettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response(services.get_settings(request.user))

    def patch(self, request):
        return Response(services.update_settings(request.user, request.data))
