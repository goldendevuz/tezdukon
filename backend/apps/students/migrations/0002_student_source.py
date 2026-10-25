from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("students", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="student",
            name="source",
            field=models.CharField(
                choices=[("MANUAL", "Qo'lda"), ("IMPORT", "Import")],
                default="MANUAL",
                db_index=True,
                max_length=10,
            ),
        ),
    ]
