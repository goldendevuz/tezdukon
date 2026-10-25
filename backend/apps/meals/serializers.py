from rest_framework import serializers

from apps.meals.models import DailyMenu, Dish, MenuItem


class DishSerializer(serializers.ModelSerializer):
    allergen_list = serializers.ListField(read_only=True)

    class Meta:
        model = Dish
        fields = "__all__"
        read_only_fields = ("created_at",)


class MenuItemSerializer(serializers.ModelSerializer):
    dish_name = serializers.CharField(source="dish.name", read_only=True)
    dish_allergens = serializers.ListField(source="dish.allergen_list", read_only=True)
    dish_calories = serializers.IntegerField(source="dish.calories", read_only=True)
    meal_type_display = serializers.CharField(source="get_meal_type_display", read_only=True)

    class Meta:
        model = MenuItem
        fields = (
            "id", "menu", "meal_type", "meal_type_display", "dish", "dish_name",
            "dish_allergens", "dish_calories", "portion_count", "serve_time",
        )
        extra_kwargs = {"menu": {"required": False}}


class DailyMenuSerializer(serializers.ModelSerializer):
    branch_name = serializers.CharField(source="branch.name", read_only=True)
    status_display = serializers.CharField(source="get_status_display", read_only=True)
    items = MenuItemSerializer(many=True, read_only=True)
    total_calories = serializers.IntegerField(read_only=True)

    class Meta:
        model = DailyMenu
        fields = "__all__"
        read_only_fields = ("status", "published_at", "created_by", "created_at", "updated_at")
