from __future__ import annotations

import sys
from pathlib import Path
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from examples.six_role_requests import image
from src.agents.content.fb_group_debate import GroupDiscussionRepurposer
from src.agents.content.image_client import FakeImageProvider, ImageGenerationRequest
from src.agents.content.social_pack_v2 import FactItem
from tests.test_content_facebook import content_job, run


def test_fake_image_provider_generates_unique_seeds_when_seed_omitted():
    provider = FakeImageProvider()
    req1 = ImageGenerationRequest(
        prompt="Morning pho bowl in Da Nang",
        negative_prompt="text, watermark",
        aspect_ratio="4:5",
        workspace_id="ws-1",
    )
    req2 = ImageGenerationRequest(
        prompt="Sunset coffee at My Khe beach",
        negative_prompt="text, watermark",
        aspect_ratio="4:5",
        workspace_id="ws-1",
    )
    res1 = provider.generate(req1)
    res2 = provider.generate(req2)

    assert res1.seed != res2.seed


def test_fb_group_debate_fallback_assets_vary_across_posts():
    repurposer = GroupDiscussionRepurposer()
    facts = [
        FactItem(fact_id="f01", text="Mở cửa 7h sáng mỗi ngày tại Sơn Trà."),
        FactItem(fact_id="f02", text="Không gian yên tĩnh có wifi ổn định."),
    ]
    pack1 = repurposer.repurpose(
        workspace_id="ws-1",
        parent_content_id="content-001",
        parent_version=1,
        title="Quán cafe làm việc từ xa Sơn Trà",
        facts=facts,
        verbatim_cta="Anh em hay ngồi góc nào chia sẻ nhé!",
    )
    pack2 = repurposer.repurpose(
        workspace_id="ws-1",
        parent_content_id="content-002",
        parent_version=1,
        title="Hải sản đêm khu vực Mỹ Khê",
        facts=facts,
        verbatim_cta="Anh em hay ăn quán nào góp ý bên dưới nhé!",
    )

    assert pack1.image_assets and pack2.image_assets
    assert pack1.image_assets[0].url != pack2.image_assets[0].url
    assert pack1.image_assets[0].asset_id != pack2.image_assets[0].asset_id
    assert pack1.ai_image_meta and pack2.ai_image_meta
    assert pack1.ai_image_meta.seed != pack2.ai_image_meta.seed


def test_run_content_skips_used_image_urls_in_favor_of_fresh_asset(client):
    seo, job = content_job(client, channels=["facebook"], assets=False)
    base_ws = job["workspace_id"]
    used_asset = {
        **image(job),
        "asset_id": str(uuid4()),
        "workspace_id": base_ws,
        "url": "https://cdn.example.com/coffee-used-before.jpg",
        "attribution": f"{seo['result']['title']} exact cover",
    }
    fresh_asset = {
        **image(job),
        "asset_id": str(uuid4()),
        "workspace_id": base_ws,
        "url": "https://cdn.example.com/fresh-unused-angle.jpg",
        "attribution": "Fresh never used image",
    }
    job["payload"]["assets"] = [used_asset, fresh_asset]
    job["payload"]["used_image_urls"] = [used_asset["url"]]
    job["payload"]["allow_ai_image"] = False

    body = run(client, job)
    result = body["result"]["result"]
    ordered_urls = [img["url"] for img in (result.get("image_assets") or [])]
    assert len(ordered_urls) >= 2
    assert ordered_urls[0] == fresh_asset["url"]
