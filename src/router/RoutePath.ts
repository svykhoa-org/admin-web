export const RoutePath = {
  // Course
  CoursePage: {
    route: 'courses',
    path: '/courses',
  },
  CourseDetailPage: {
    route: ':id',
    path: '/courses/:id',
    getPath: (id: string) => `/courses/${id}`,
  },
  CourseOverviewPage: {
    route: 'overview',
    getPath: (id: string) => `/courses/${id}/overview`,
  },
  CourseContentPage: {
    route: 'content',
    getPath: (id: string) => `/courses/${id}/content`,
  },
  CourseLearnersPage: {
    route: 'learners',
    getPath: (id: string) => `/courses/${id}/learners`,
  },
  CourseExamsPage: {
    route: 'exams',
    getPath: (id: string) => `/courses/${id}/exams`,
  },
  CourseExamEditPage: {
    route: 'exams/:quizId',
    getPath: (id: string, quizId: string) => `/courses/${id}/exams/${quizId}`,
  },
  CourseSettingsPage: {
    route: 'settings',
    getPath: (id: string) => `/courses/${id}/settings`,
  },

  // Document Classify
  DocumentClassifyPage: {
    route: 'document-classify',
    path: '/document-classify',
  },
  DocumentClassifyCreatePage: {
    route: 'create',
    path: '/document-classify/create',
  },
  DocumentClassifyUpdatePage: {
    route: ':id/edit',
    path: '/document-classify/:id/edit',
    getPath: (id: string) => `/document-classify/${id}/edit`,
  },

  // Document
  DocumentPage: {
    route: 'documents',
    path: '/documents',
  },
  DocumentCreatePage: {
    route: 'create',
    path: '/documents/create',
  },
  DocumentUpdatePage: {
    route: ':id/edit',
    path: '/documents/:id/edit',
    getPath: (id: string) => `/documents/${id}/edit`,
  },

  // Article
  ArticlePage: {
    route: 'articles',
    path: '/articles',
  },
  ArticleCreatePage: {
    route: 'create',
    path: '/articles/create',
  },
  ArticleUpdatePage: {
    route: ':id/edit',
    path: '/articles/:id/edit',
    getPath: (id: string) => `/articles/${id}/edit`,
  },
  ArticleCategoryPage: {
    route: 'article-categories',
    path: '/article-categories',
  },

  // Bulletin (Thông báo)
  BulletinPage: {
    route: 'bulletins',
    path: '/bulletins',
  },
  BulletinCreatePage: {
    route: 'create',
    path: '/bulletins/create',
  },
  BulletinUpdatePage: {
    route: ':id/edit',
    path: '/bulletins/:id/edit',
    getPath: (id: string) => `/bulletins/${id}/edit`,
  },
  BulletinCategoryPage: {
    route: 'bulletin-categories',
    path: '/bulletin-categories',
  },

  // Document License
  DocumentLicensePage: {
    route: 'document-licenses',
    path: '/document-licenses',
  },
  DocumentLicenseDetailPage: {
    route: ':id',
    path: '/document-licenses/:id',
    getPath: (id: string) => `/document-licenses/${id}`,
  },
  DocumentTracePage: {
    route: 'trace',
    path: '/document-licenses/trace',
  },

  // User
  UserPage: {
    route: 'users',
    path: '/users',
  },
  UserCreatePage: {
    route: 'create',
    path: '/users/create',
  },
  UserDetailPage: {
    route: ':id',
    path: '/users/:id',
    getPath: (id: string) => `/users/${id}`,
  },

  // Course Category
  CourseCategoryPage: {
    route: 'course-categories',
    path: '/course-categories',
  },
  CourseCategoryCreatePage: {
    route: 'create',
    path: '/course-categories/create',
  },
  CourseCategoryDetailPage: {
    route: ':id',
    path: '/course-categories/:id',
    getPath: (id: string) => `/course-categories/${id}`,
  },

  // Course Tag
  CourseTagPage: {
    route: 'course-tags',
    path: '/course-tags',
  },
  CourseTagCreatePage: {
    route: 'create',
    path: '/course-tags/create',
  },
  CourseTagDetailPage: {
    route: ':id',
    path: '/course-tags/:id',
    getPath: (id: string) => `/course-tags/${id}`,
  },

  // Quiz
  QuizDetailPage: {
    route: 'quizzes/:id',
    path: '/quizzes/:id',
    getPath: (id: string) => `/quizzes/${id}`,
  },

  // Enrollment
  EnrollmentPage: {
    route: 'enrollments',
    path: '/enrollments',
  },
  EnrollmentDetailPage: {
    route: ':id',
    path: '/enrollments/:id',
    getPath: (id: string) => `/enrollments/${id}`,
  },

  // Doctor Verification
  VerificationPage: {
    route: 'verifications',
    path: '/verifications',
  },
  VerificationDetailPage: {
    route: ':id',
    path: '/verifications/:id',
    getPath: (id: string) => `/verifications/${id}`,
  },

  // Certificate
  CertificatePage: {
    route: 'certificates',
    path: '/certificates',
  },

  // Order
  OrderPage: {
    route: 'orders',
    path: '/orders',
  },
  OrderDetailPage: {
    route: ':id',
    path: '/orders/:id',
    getPath: (id: string) => `/orders/${id}`,
  },

  // Payment transactions needing staff review
  PaymentTransactionPage: {
    route: 'payment-transactions',
    path: '/payment-transactions',
  },

  // Video Library
  VideoLibraryPage: {
    route: 'videos',
    path: '/videos',
  },

  // Settings
  SettingsPage: {
    route: 'settings',
    path: '/settings',
  },
  GeneralSettingsPage: {
    route: 'general',
    path: '/settings/general',
  },

  // Forum
  ForumStructurePage: {
    route: 'forum/structure',
    path: '/forum/structure',
  },
  ForumCategoryPage: {
    route: 'forum/categories',
    path: '/forum/categories',
  },
  ForumSubCategoryPage: {
    route: 'forum/sub-categories',
    path: '/forum/sub-categories',
  },
  ForumPrefixTagPage: {
    route: 'forum/prefix-tags',
    path: '/forum/prefix-tags',
  },
  ForumThreadModerationPage: {
    route: 'forum/threads',
    path: '/forum/threads',
  },
  ForumThreadDetailPage: {
    route: 'forum/threads/:id',
    path: '/forum/threads/:id',
    getPath: (id: string) => `/forum/threads/${id}`,
  },
  ForumReportPage: {
    route: 'forum/reports',
    path: '/forum/reports',
  },
}
