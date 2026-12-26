"""商品模块 · 测试"""
from datetime import timedelta

from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from .models import Category, Product, Spec


class CategoryModelTest(TestCase):
    def test_create_category(self):
        cat = Category.objects.create(name="测试分类", sort_order=1, icon="☕")
        self.assertEqual(cat.name, "测试分类")
        self.assertEqual(cat.sort_order, 1)


class ProductModelTest(TestCase):
    def setUp(self):
        self.cat = Category.objects.create(name="咖啡豆")

    def test_create_product(self):
        p = Product.objects.create(
            name="测试商品", category=self.cat,
            price=99.00, stock=10, status="on",
        )
        self.assertEqual(p.price, 99.00)
        self.assertEqual(p.status, "on")

    def test_product_with_specs(self):
        p = Product.objects.create(
            name="多规格商品", category=self.cat,
            price=128.00, stock=100,
        )
        Spec.objects.create(product=p, name="200g", price=68.00, stock=30)
        Spec.objects.create(product=p, name="500g", price=158.00, stock=20)
        self.assertEqual(p.specs.count(), 2)

    def test_off_product_not_in_queryset(self):
        Product.objects.create(name="下架商品", category=self.cat, status="off")
        self.assertEqual(Product.objects.filter(status="on").count(), 0)

    def test_default_sort_order(self):
        p = Product.objects.create(name="默认排序商品", category=self.cat)
        self.assertEqual(p.sort_order, 999)


class ProductAPITest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.cat = Category.objects.create(name="袋装咖啡豆")
        self.p1 = Product.objects.create(
            name="耶加雪菲", category=self.cat, price=88.00, stock=50,
        )
        self.p2 = Product.objects.create(
            name="曼特宁", category=self.cat, price=75.00, stock=30,
        )
        Spec.objects.create(product=self.p1, name="200g", price=88.00, stock=30)
        # 第二个分类（用于验证过滤真正生效）
        self.cat2 = Category.objects.create(name="罐装咖啡豆")
        self.p3 = Product.objects.create(
            name="巴西喜拉多", category=self.cat2, price=68.00, stock=60,
        )

    def test_category_list(self):
        resp = self.client.get(reverse("category-list"))
        self.assertEqual(resp.status_code, 200)
        data = resp.json()
        results = data["data"]["results"]  # 分页格式
        self.assertGreaterEqual(len(results), 1)
        names = [c["name"] for c in results]
        self.assertIn("袋装咖啡豆", names)

    def test_product_list(self):
        resp = self.client.get(reverse("product-list"))
        self.assertEqual(resp.status_code, 200)
        results = resp.json()["data"]["results"]
        self.assertEqual(len(results), 3)

    def test_product_list_filter_by_category(self):
        resp = self.client.get(reverse("product-list") + f"?category={self.cat.id}")
        self.assertEqual(resp.status_code, 200)
        results = resp.json()["data"]["results"]
        self.assertEqual(len(results), 2)
        self.assertTrue(all(p["category"] == self.cat.id for p in results))

    def test_product_list_filter_by_category2(self):
        resp = self.client.get(reverse("product-list") + f"?category={self.cat2.id}")
        self.assertEqual(resp.status_code, 200)
        results = resp.json()["data"]["results"]
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]["name"], "巴西喜拉多")

    def test_product_detail(self):
        resp = self.client.get(reverse("product-detail", args=[self.p1.id]))
        self.assertEqual(resp.status_code, 200)
        data = resp.json()["data"]
        self.assertEqual(data["name"], "耶加雪菲")
        self.assertEqual(data["category_name"], "袋装咖啡豆")
        self.assertEqual(len(data["specs"]), 1)
        self.assertEqual(data["specs"][0]["name"], "200g")

    def test_off_product_not_listed(self):
        Product.objects.create(name="隐藏商品", category=self.cat, status="off")
        resp = self.client.get(reverse("product-list"))
        results = resp.json()["data"]["results"]
        self.assertEqual(len(results), 3)  # 3 个上架商品，隐藏的不出现

    def test_product_detail_404(self):
        resp = self.client.get(reverse("product-detail", args=[9999]))
        self.assertEqual(resp.status_code, 404)


class ProductOrderingTest(TestCase):
    """商品默认排序：按分类分组（服务类最后），同分类内按 sort_order、再按创建时间倒序"""

    def setUp(self):
        self.client = APIClient()
        self.bag = Category.objects.create(name="袋装咖啡豆", sort_order=1)
        self.can = Category.objects.create(name="罐装咖啡豆", sort_order=2)
        self.drip = Category.objects.create(name="挂耳咖啡", sort_order=5)
        self.service = Category.objects.create(name="烘焙服务", sort_order=6)

        # 故意以乱序创建，验证排序不依赖创建顺序
        self.odm = Product.objects.create(
            name="ODM打样", category=self.service, price=200.00, sort_order=2,
        )
        self.bag_a = Product.objects.create(
            name="经典意式拼配", category=self.bag, price=109.00, sort_order=10,
        )
        self.drip_b = Product.objects.create(
            name="巴西挂耳", category=self.drip, price=59.00, sort_order=20,
        )
        self.can_a = Product.objects.create(
            name="意式拼配咖啡豆", category=self.can, price=59.00, sort_order=2,
        )
        self.drip_a = Product.objects.create(
            name="耶加雪菲挂耳", category=self.drip, price=69.00, sort_order=10,
        )
        self.can_b = Product.objects.create(
            name="曼特宁咖啡豆", category=self.can, price=69.00, sort_order=1,
        )
        self.roast = Product.objects.create(
            name="咖啡烘焙", category=self.service, price=10.00, sort_order=1,
        )
        self.bag_b = Product.objects.create(
            name="第二款袋装", category=self.bag, price=99.00, sort_order=20,
        )

    def _results(self, query=""):
        resp = self.client.get(reverse("product-list") + query)
        self.assertEqual(resp.status_code, 200)
        return resp.json()["data"]["results"]

    def test_default_order_groups_by_category(self):
        names = [p["name"] for p in self._results()]
        self.assertEqual(names, [
            "经典意式拼配", "第二款袋装",
            "曼特宁咖啡豆", "意式拼配咖啡豆",
            "耶加雪菲挂耳", "巴西挂耳",
            "咖啡烘焙", "ODM打样",
        ])

    def test_service_products_last(self):
        names = [p["name"] for p in self._results()]
        self.assertEqual(names[-2:], ["咖啡烘焙", "ODM打样"])

    def test_same_category_adjacent(self):
        results = self._results()
        cat_blocks = []
        for p in results:
            if not cat_blocks or cat_blocks[-1] != p["category"]:
                cat_blocks.append(p["category"])
        # 同一分类在列表中只出现一次，即同分类商品全部相邻
        self.assertEqual(len(cat_blocks), len(set(cat_blocks)))

    def test_same_sort_order_falls_back_to_created_at_desc(self):
        cat = Category.objects.create(name="同值分类", sort_order=9)
        older = Product.objects.create(name="早建商品", category=cat, sort_order=999)
        newer = Product.objects.create(name="新建商品", category=cat, sort_order=999)
        Product.objects.filter(pk=older.pk).update(
            created_at=timezone.now() - timedelta(days=1),
        )
        results = self._results(f"?category={cat.id}")
        self.assertEqual([p["name"] for p in results], ["新建商品", "早建商品"])

    def test_explicit_ordering_overrides_default(self):
        prices = [float(p["price"]) for p in self._results("?ordering=price")]
        self.assertEqual(prices, sorted(prices))
        prices_desc = [float(p["price"]) for p in self._results("?ordering=-price")]
        self.assertEqual(prices_desc, sorted(prices_desc, reverse=True))

    def test_model_queryset_default_order(self):
        names = list(Product.objects.values_list("name", flat=True))
        self.assertEqual(names[:2], ["经典意式拼配", "第二款袋装"])
        self.assertEqual(names[-2:], ["咖啡烘焙", "ODM打样"])
