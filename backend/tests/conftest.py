import os
import tempfile

os.environ.setdefault("BTL_DATA_DIR", tempfile.mkdtemp(prefix="btl-test-"))
