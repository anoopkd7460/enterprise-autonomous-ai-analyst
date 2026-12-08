
"""
Phase 13 - Add RBAC role to existing PostgreSQL users.

Existing users receive the least-privileged viewer role.
Safe to rerun when the migration is already applied.
"""

from sqlalchemy import text

from app.auth.auth_db import auth_engine


def migrate_roles():
    with auth_engine.begin() as connection:
        connection.execute(
            text(
                """
                ALTER TABLE public.users
                ADD COLUMN IF NOT EXISTS role VARCHAR(20)
                NOT NULL DEFAULT 'viewer'
                """
            )
        )

        connection.execute(
            text(
                """
                UPDATE public.users
                SET role = 'viewer'
                WHERE role IS NULL
                """
            )
        )

        connection.execute(
            text(
                """
                ALTER TABLE public.users
                ALTER COLUMN role SET DEFAULT 'viewer',
                ALTER COLUMN role SET NOT NULL
                """
            )
        )

        connection.execute(
            text(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1
                        FROM pg_constraint
                        WHERE conname = 'ck_users_role'
                          AND conrelid = 'public.users'::regclass
                    ) THEN
                        ALTER TABLE public.users
                        ADD CONSTRAINT ck_users_role
                        CHECK (
                            role IN (
                                'admin',
                                'analyst',
                                'viewer'
                            )
                        );
                    END IF;
                END
                $$;
                """
            )
        )

    print("RBAC database migration completed.")


if __name__ == "__main__":
    migrate_roles()
