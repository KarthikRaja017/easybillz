from ..models import AuditLog


def audit(db, user, action, entity=None, entity_id=None, details=None, org_id=None):
    db.add(AuditLog(org_id=org_id or getattr(user, "effective_org_id", None) or getattr(user, "org_id", None),
                    user_id=getattr(user, "id", None), user_email=getattr(user, "email", None),
                    action=action, entity=entity, entity_id=entity_id, details=details or {}))
