from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from django.conf import settings

from .models import *
from .serializers import *

@ensure_csrf_cookie
class MeView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]

    def get(self, request):
        user = request.user.is_authenticated
        serializer = UserSer(user).data
        return Response({
            "user": serializer or None, 
            "signup_enabled": settings.SIGNUP_ENABLED
        }, status=status.HTTP_200_OK)

@csrf_protect
class SignupView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [AllowAny]

    def post(self, request):
        if not settings.SIGNUP_ENABLED:
            return Response({"detail": "Signup is disabled."}, status=status.HTTP_403_FORBIDDEN)

        serializer = SignupSer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            login(request, user)
            return Response({"user": UserSer(user).data}, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

@method_decorator(csrf_protect, name='dispatch')
class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        serializer = LoginSer(data=request.data)
        if serializer.is_valid():
            request.user.authenticate(serializer.validated_data["email"], serializer.validated_data["password"])
            return Response({"detail": "Login successful."}, status=status.HTTP_200_OK)
        else:
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class LogoutView(APIView):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]

    def post(self, request):
        logout(request)
        return Response({"detail": "Logout successful."}, status=status.HTTP_200_OK)