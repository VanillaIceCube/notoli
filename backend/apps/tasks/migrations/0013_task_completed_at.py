from django.db import migrations, models


def backfill_completed_tasks(apps, schema_editor):
    tasks = apps.get_model("notes", "Task").objects.using(
        schema_editor.connection.alias
    )
    tasks.filter(status="Complete").update(completed_at=models.F("updated_at"))


class Migration(migrations.Migration):
    dependencies = [("notes", "0012_task_terminology")]

    operations = [
        migrations.AddField(
            model_name="task",
            name="completed_at",
            field=models.DateTimeField(null=True, editable=False),
        ),
        migrations.RunPython(backfill_completed_tasks, migrations.RunPython.noop),
    ]
